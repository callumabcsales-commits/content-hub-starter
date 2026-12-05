#!/usr/bin/env python3
"""
scan.py: find each creator's outlier reels and transcribe them.

  1. Apify pulls each creator's profile and latest posts (one run for everyone).
  2. Outliers: reels at `outlierMultiple`x or more of that creator's usual views (content.config.json).
     Usual views = the median of their reels at least 7 days old (newer ones are still growing), leaving
     out test uploads under 100 views. Every stored reel is re-measured each scan.
  3. Transcript: Groq Whisper (free plan), paced to stay inside its limits.
  4. Then the free reports: hook patterns and formats (data/hook-patterns.md, data/format-finder.md).

Everything lands in data/research.db. Re-running skips reels already transcribed.

  python3 research/scan.py                 every handle in creators.txt
  python3 research/scan.py handle1 handle2
"""

import argparse
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (DATA, HERE, canon, config, db, download, handles, is_reel, keys, need, now,  # noqa: E402
                    posts, profiles, save_image, views_of)

DEAD_VIEWS = 100            # under this a reel is a test upload: left out of the median
LOW_ENGAGEMENT = 0.005      # likes + comments under 0.5% of views: the views may be paid or pushed
BASELINE_MIN_AGE_DAYS = 7
BASELINE_MIN_REELS = 8      # fewer settled reels than this: use every live reel
GROQ_MODEL = "whisper-large-v3-turbo"
GROQ_GAP_SECONDS = 3.2      # free plan: 20 requests a minute
GROQ_HOUR_SECONDS = 7000    # 7,200 audio seconds an hour
GROQ_DAY_SECONDS = 28000    # 28,800 a day


def age_days(p, at):
    try:
        return (at - datetime.fromisoformat(p["timestamp"].replace("Z", "+00:00"))).days
    except Exception:
        return 0


def usual_views(reels):
    at = datetime.now(timezone.utc)
    live = [r for r in reels if (views_of(r) or 0) >= DEAD_VIEWS]
    settled = [r for r in live if age_days(r, at) >= BASELINE_MIN_AGE_DAYS]
    pool = settled if len(settled) >= BASELINE_MIN_REELS else live or reels
    return statistics.median(views_of(r) or 0 for r in pool)


class NoAudio(Exception):
    pass


def audio_only(path):
    """Groq gets a small mono MP3, not the video (its free plan caps uploads). Needs ffmpeg."""
    streams = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", path],
                             capture_output=True, text=True, timeout=60).stdout
    if not streams.strip():
        raise NoAudio()
    out = path.rsplit(".", 1)[0] + ".mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k", out], check=True, timeout=180)
    os.remove(path)
    return out


def audio_seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, timeout=60).stdout
    return float(out.strip() or 0)


def wait_for_groq(con, seconds):
    while True:
        t = time.time()
        hour = con.execute("select coalesce(sum(seconds),0) from groq_usage where at>?", (t - 3600,)).fetchone()[0]
        day = con.execute("select coalesce(sum(seconds),0) from groq_usage where at>?", (t - 86400,)).fetchone()[0]
        if day + seconds > GROQ_DAY_SECONDS:
            raise RuntimeError("Groq's daily audio limit is used up; the rest get transcribed next scan")
        if hour + seconds <= GROQ_HOUR_SECONDS:
            return
        oldest = con.execute("select min(at) from groq_usage where at>?", (t - 3600,)).fetchone()[0]
        wait = int(oldest + 3600 - t) + 5
        print(f"    Groq hourly limit reached, pausing {wait // 60} min")
        time.sleep(wait)


def groq_transcribe(key, path):
    boundary = uuid.uuid4().hex
    parts = [f'--{boundary}\r\nContent-Disposition: form-data; name="{n}"\r\n\r\n{v}\r\n'.encode()
             for n, v in (("model", GROQ_MODEL), ("response_format", "verbose_json"))]
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="reel.mp3"\r\nContent-Type: audio/mpeg\r\n\r\n'.encode())
    parts.append(open(path, "rb").read())
    parts.append(f"\r\n--{boundary}--\r\n".encode())
    req = urllib.request.Request("https://api.groq.com/openai/v1/audio/transcriptions", data=b"".join(parts),
                                 headers={"Authorization": f"Bearer {key}", "User-Agent": "content-hub/1",
                                          "Content-Type": f"multipart/form-data; boundary={boundary}"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                out = json.load(r)
            segs = [{"start": round(s["start"], 1), "end": round(s["end"], 1), "text": s["text"].strip()} for s in out.get("segments", [])]
            return out.get("text", "").strip(), segs
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 3:
                wait = int(e.headers.get("retry-after") or 30)
                print(f"    Groq rate limit, waiting {wait}s")
                time.sleep(wait)
                continue
            raise


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("handles", nargs="*")
    a = ap.parse_args()
    hs = [h.lstrip("@").lower() for h in a.handles] or handles()
    if not hs:
        raise SystemExit("No creators in creators.txt. Add some on the Research page.")
    k = keys()
    apify_token = need(k, "APIFY_API_TOKEN")
    groq_key = need(k, "GROQ_API_KEY")
    cfg = config().get("research", {})
    multiple = float(cfg.get("outlierMultiple", 2))
    limit = int(cfg.get("postsPerCreator", 40))
    con = db()
    stamp = now()

    print(f"Apify: profiles and the latest {limit} posts of {len(hs)} creator(s)")
    profs = profiles(apify_token, hs)
    by_handle = posts(apify_token, hs, limit)
    todo = []  # (permalink, video url)
    for h in hs:
        prof = profs.get(h, {})
        reels = [p for p in by_handle.get(h, []) if is_reel(p) and views_of(p)]
        if prof.get("private"):
            print(f"@{h}: private account, skipped")
            continue
        if not reels:
            print(f"@{h}: no reels with views found")
            continue
        med = usual_views(reels)
        con.execute("""insert or replace into creators (handle, name, followers, median_views, reels_checked, last_scanned, profile_picture_url)
                       values (?,?,?,?,?,?,?)""",
                    (h, prof.get("fullName") or h, prof.get("followersCount"), med, len(reels), stamp,
                     save_image(prof.get("profilePicUrlHD") or prof.get("profilePicUrl"), f"creator-{h}")))
        if med:
            con.execute("update reels set multiple = round(views * 1.0 / ?, 1) where handle = ? and views is not null", (med, h))
        hits = [p for p in reels if med and views_of(p) >= multiple * med]
        for p in hits:
            link = canon(p["url"])
            v = views_of(p)
            thumb = save_image(p.get("displayUrl"), "reel-" + link.rstrip("/").split("/")[-1])
            con.execute("""insert into reels (permalink, handle, posted_at, views, likes, comments, multiple, caption, status,
                           scanned_at, thumbnail_url, first_seen) values (?,?,?,?,?,?,?,?,?,?,?,?)
                           on conflict(permalink) do update set views=excluded.views, likes=excluded.likes,
                           comments=excluded.comments, multiple=excluded.multiple, scanned_at=excluded.scanned_at,
                           thumbnail_url=coalesce(excluded.thumbnail_url, thumbnail_url)""",
                        (link, h, p.get("timestamp"), v, p.get("likesCount"), p.get("commentsCount"), round(v / med, 1),
                         p.get("caption"), "new", stamp, thumb, stamp))
            status = con.execute("select status from reels where permalink=?", (link,)).fetchone()[0]
            if status not in ("transcribed", "no_audio"):
                todo.append((link, p.get("videoUrl")))
        print(f"@{h}: {len(reels)} reels, usual {int(med):,} views, {len(hits)} outliers")
    con.execute("update reels set low_engagement = (coalesce(likes,0) + coalesce(comments,0)) < ? * views", (LOW_ENGAGEMENT,))
    con.commit()

    print(f"\nTranscribing {len(todo)} reel(s) with Groq")
    tmp = tempfile.mkdtemp()
    for i, (link, url) in enumerate(todo, 1):
        if not url:
            con.execute("update reels set status='no_video' where permalink=?", (link,))
            continue
        path = os.path.join(tmp, f"{i}.mp4")
        try:
            download(url, path)
            path = audio_only(path)
            secs = audio_seconds(path)
            wait_for_groq(con, secs)
            text, segs = groq_transcribe(groq_key, path)
            con.execute("insert into groq_usage values (?,?)", (time.time(), max(secs, 10)))
            con.execute("update reels set status='transcribed', transcript=?, transcript_source='groq', segments=? where permalink=?",
                        (text, json.dumps(segs), link))
            print(f"  {i}/{len(todo)} {len(text.split()):4} words  {link}")
        except NoAudio:
            con.execute("update reels set status='no_audio' where permalink=?", (link,))
            print(f"  {i}/{len(todo)} no sound, skipped  {link}")
        except FileNotFoundError:
            raise SystemExit("ffmpeg is not installed. Run: brew install ffmpeg")
        except Exception as e:  # one bad reel never stops the run
            con.execute("update reels set status='failed' where permalink=? and transcript is null", (link,))
            print(f"  {i}/{len(todo)} failed: {e}  {link}")
        finally:
            if os.path.exists(path):
                os.remove(path)
        con.commit()
        time.sleep(GROQ_GAP_SECONDS)

    print("\nreels in the database:", dict(con.execute("select status, count(*) from reels group by 1").fetchall()))
    con.close()
    # The free reports (word rules, no outside calls), rebuilt so they never lag a scan.
    for script in ("hook_patterns.py", "format_finder.py"):
        subprocess.run([sys.executable, os.path.join(HERE, script)], check=False)
    print(f"Done. Reports in {DATA}")


if __name__ == "__main__":
    main()
