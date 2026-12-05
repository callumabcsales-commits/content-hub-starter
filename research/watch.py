#!/usr/bin/env python3
"""
watch.py: Gemini watches a reel frame by frame and writes a breakdown detailed enough to recreate it:
the first 3 seconds, a shot-by-shot timeline, assets, motion design, look, edit, production level,
and what you must match to get the same effect.

Runs when you save a reel on the Research page (or press "Watch it"). Answers go to data/research.db
(table `visual`), and the hook, format, structure, angle and CTA are copied onto the reel.

  python3 research/watch.py https://www.instagram.com/p/CODE/ [more links]
  python3 research/watch.py LINK --print       also print the answer
"""

import argparse
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (canon, db, download, gemini_delete, gemini_json, gemini_upload,  # noqa: E402
                    keys, need, now, video_part, video_urls)

PROMPT = """You are a senior motion designer and short-form video editor. Watch this Instagram reel
frame by frame and listen to it. Someone will try to RECREATE its effect, so vague labels are
useless: "uses visual cards" or "has animations" is a failed answer. Name exactly what each thing
looks like, how it moves and how it was probably built, in enough detail that a designer could
rebuild it and get the same quality.

Rules:
- Describe only what you see and hear. When you infer (a tool, a font, a source), say so in the
  field's "guess" wording and give a confidence 0-1.
- Quote on-screen text exactly as shown.
- Times in seconds from the start.

Return JSON with exactly these keys:
{
  "summary": "two sentences: what the reel is and what carries it (the words, the visuals, or both)",
  "first_3_seconds": {"seen": "...", "heard": "...", "why_the_thumb_stops": "..."},
  "timeline": [
    {"start": 0.0, "end": 2.5,
     "shot": "face to camera / screen recording / B-roll / motion graphic / AI-generated / stock / mix",
     "on_screen_text": "exact text or empty",
     "what_you_see": "concrete description of the frame",
     "motion": "exactly how things move: what animates, direction, speed, easing, camera moves",
     "assets": ["each distinct asset in this shot"],
     "transition_out": "hard cut / whip / zoom / match cut / ..."}
  ],
  "assets": [
    {"what": "specific description, e.g. 'isometric 3D village render with soft shadows'",
     "type": "3D render / UI screenshot / screen recording / AI image / AI video / stock / meme / logo / icon set / chart / custom illustration / photo",
     "likely_source": "how it was probably made or where it came from (guess)",
     "used_how": "...", "confidence": 0.0}
  ],
  "motion_design": [
    {"technique": "specific technique, e.g. 'word-by-word kinetic captions, scale 80%->100% with overshoot, yellow highlight on keyword'",
     "where": "times", "likely_tool": "After Effects / CapCut template / Premiere / Remotion / Canva / Jitter / Rive / AI video / ... (guess)",
     "difficulty": "easy / medium / hard", "confidence": 0.0}
  ],
  "visual_style": {
    "palette": ["hex guesses with what they are used for"],
    "typography": "font family or closest match (guess), weight, case, size on screen, position, stroke/shadow, caption style",
    "framing": "how the creator / content sits in the 9:16 frame, safe zones",
    "camera_and_light": "if filmed: camera, lens feel, lighting, background, wardrobe",
    "overall_look": "one line a designer would understand"
  },
  "edit": {"cuts": 0, "avg_shot_seconds": 0.0, "pace": "how pace changes across the reel",
           "zooms_punch_ins": "...", "sound_design": "music style, whooshes, risers, SFX tied to visuals",
           "captions": "burned-in captions? style?"},
  "production": {"level": 1, "level_meaning": "1 = phone + auto captions, 5 = studio motion team",
                 "estimated_hours": "...", "skills_needed": ["..."], "tools_needed": ["..."]},
  "recreate": {
    "must_match": ["the specific things that create the effect; skip these and it fails"],
    "cheap_copy_mistakes": ["what a lazy version would get wrong"],
    "cheaper_route_that_still_works": "how to get 80% of the effect with less, or 'none'"
  },
  "breakdown": {"hook": "the opening line or visual, exact", "hook_why": "why it stops the scroll",
                "format": "talking head / screen tour / motion explainer / skit / ...",
                "structure": "beat -> beat -> beat", "angle": "...", "cta": "exact CTA or 'none'"}
}"""


def context_for(con, url):
    """The reel's caption and numbers, so Gemini judges it with what Instagram shows."""
    r = con.execute("""select r.handle, r.views, r.likes, r.comments, r.multiple, r.caption, c.median_views
                       from reels r left join creators c using (handle) where r.permalink=?""", (url,)).fetchone()
    if not r:
        return ""
    handle, views, likes, comments, mult, caption, median = r
    return (f"\n\nWhat Instagram shows for this reel (context, not part of the video): creator @{handle}; "
            f"{views} views, {likes} likes, {comments} comments; that is {mult}x the creator's usual "
            f"{median} views. Caption: {json.dumps((caption or '')[:2000])}")


def stamp(con, url, **cols):
    con.execute("insert into visual (permalink, status, started_at) values (?, 'watching', ?) on conflict (permalink) do nothing", (url, now()))
    sets = ", ".join(f"{k}=?" for k in cols)
    con.execute(f"update visual set {sets} where permalink=?", (*cols.values(), url))
    con.commit()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("urls", nargs="+")
    ap.add_argument("--fps", type=float, default=3)
    ap.add_argument("--print", action="store_true", dest="show")
    a = ap.parse_args()
    k = keys()
    gemini_key = need(k, "GEMINI_API_KEY")
    apify_token = need(k, "APIFY_API_TOKEN")
    urls = [canon(u) for u in a.urls]
    con = db()
    for u in urls:
        stamp(con, u, status="watching", error=None, started_at=now())
    print(f"Apify: video links for {len(urls)} reel(s)")
    found = video_urls(apify_token, urls)
    failed = 0
    tmp = tempfile.mkdtemp()
    for u in urls:
        if u not in found:
            stamp(con, u, status="failed", error="Couldn't get the video file from Apify (private, deleted or not a reel)")
            print(f"{u}: no video")
            failed += 1
            continue
        path = os.path.join(tmp, "reel.mp4")
        info = None
        try:
            download(found[u], path)
            info = gemini_upload(gemini_key, path)
            result, usage, model = gemini_json(gemini_key, [video_part(info, a.fps), {"text": PROMPT + context_for(con, u)}])
            stamp(con, u, status="done", model=model, result=json.dumps(result, ensure_ascii=False),
                  usage=json.dumps(usage), watched_at=now(), error=None)
            b = result.get("breakdown") or {}
            con.execute("""update reels set hook=coalesce(?, hook), hook_why=coalesce(?, hook_why), format=coalesce(?, format),
                           structure=coalesce(?, structure), angle=coalesce(?, angle), cta=coalesce(?, cta) where permalink=?""",
                        (b.get("hook"), b.get("hook_why"), b.get("format"), b.get("structure"), b.get("angle"), b.get("cta"), u))
            con.commit()
            print(f"{u}: watched. {result.get('summary', '')}")
            if a.show:
                print(json.dumps(result, indent=2, ensure_ascii=False))
        except Exception as e:  # one bad reel never stops the others
            stamp(con, u, status="failed", error=str(e)[:500])
            print(f"{u}: failed: {e}")
            failed += 1
        finally:
            if info:
                gemini_delete(gemini_key, info)
            if os.path.exists(path):
                os.remove(path)
    con.close()
    if failed == len(urls):
        sys.exit(1)


if __name__ == "__main__":
    main()
