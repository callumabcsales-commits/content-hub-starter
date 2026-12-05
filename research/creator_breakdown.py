#!/usr/bin/env python3
"""
creator_breakdown.py: the whole strategy of one creator, from their last posts.

  1. Apify: their profile (bio, link, followers) and last posts.
  2. Gemini watches every post and tags it: topic, format, hook, who it's for, funnel stage, CTA, offer.
  3. Claude Code (your own Claude plan) reads it all and writes the strategy: who they sell to, what they
     sell, how top / middle / bottom of the funnel work, hooks and formats that work, what flops,
     and what YOU should steal (using profile/me.md and profile/voice.md).

Answers go to data/research.db (creator_posts, creator_breakdown) and show on the Creators page.
Posts already watched are skipped next time, so a re-run only pays for new posts.

  python3 research/creator_breakdown.py handle [handle2] [--limit 30] [--workers 4] [--fresh]
"""

import argparse
import base64
import json
import os
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from statistics import median

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (canon, claude_json, config, db, download, gemini_delete, gemini_json,  # noqa: E402
                    gemini_upload, keys, need, now, posts, profile_text, profiles, video_part, views_of)

POST_PROMPT = """You are a short-form content strategist. Watch (or look at) this Instagram post from
@{handle} and listen to it. Judge it from what is actually shown and said, plus the caption and numbers below.

Funnel stage = WHO THE CONTENT IS MADE FOR, judged from the content itself. The CTA does not decide
the stage: many creators put "comment X and I'll send you the guide" on every post. Record the CTA in
"cta", but stage the post by its content.
- "top": built for reach. Broad, relatable or funny, works for people who don't care about the niche
  (jokes, memes, trends, hot takes on big news, "look at this crazy thing" for a general audience).
- "middle": for people already interested in the niche. Teaches, demos, workflows, tutorials,
  opinions on the craft. Builds trust and authority with fellow enthusiasts.
- "bottom": speaks to the exact buyer of what the creator sells: their pain in their words, client
  results or case studies, proof the offer works, the offer itself, objections handled, "book a call".

Return JSON with exactly these keys:
{{
  "summary": "one sentence: what the post is",
  "topic": "short topic label",
  "format": "talking head / screen tour / skit / meme / motion explainer / carousel / photo / ...",
  "hook": "the opening line or visual, exact",
  "hook_type": "short label, e.g. contrarian, curiosity gap, result first, relatable pain, joke setup",
  "who_its_for": "the viewer this is made for, specific",
  "funnel_stage": "top / middle / bottom",
  "stage_why": "one sentence, from what you saw",
  "stage_confidence": 0.0,
  "cta": "exact CTA or 'none'",
  "offer_mentioned": "product, service, lead magnet or community named or shown, or 'none'",
  "production_level": 1,
  "why_it_did_how_it_did": "one sentence tying the numbers to what is in the post"
}}
production_level: 1 = phone + auto captions, 5 = studio motion team."""

STRATEGY_PROMPT = """You are a content strategist. Below is everything we know about @{handle}'s Instagram:
profile, bio, bio link, and their last {n} posts, each already watched by a video model that tagged it with a
funnel stage (top = reach, middle = people into the niche, bottom = the exact buyer).

{reader}
They read this on a page, fast.
Rules:
- Plain English, no jargon. Short. Respect every word limit below.
- Each bullet leads with the point, then the evidence (a number, or a post code like DfYxgcINO9K).
- Where the video model's stage looks wrong, re-judge it in "re_judged".
{comment_rule}
Return only JSON, with exactly these keys:
{{
  "one_line": "their whole strategy, max 25 words",
  "who_they_sell_to": "the buyer, max 15 words",
  "who_detail": ["2-4 bullets, max 25 words each: evidence for the buyer, and any gap between bio and audience"],
  "what_they_sell": ["one bullet per offer, max 20 words: what it is, how it's sold, price if shown"],
  "money_mostly_from": "max 15 words",
  "funnel": {{
    "top":    {{"what_it_is": "max 25 words", "works": ["2-3 bullets, max 20 words each"], "best": ["permalink", "permalink", "permalink"]}},
    "middle": {{"what_it_is": "...", "works": ["..."], "best": ["..."]}},
    "bottom": {{"what_it_is": "... (or 'They post none' if none)", "works": ["..."], "best": ["..."]}}
  }},
  "how_the_stages_connect": "max 30 words",
  "cadence": "max 20 words",
  "hooks_that_work": ["max 4 bullets, max 20 words each, with views"],
  "formats_that_work": ["max 4 bullets, max 20 words each"],
  "what_flops": ["max 3 bullets, max 20 words each"],
  "steal_for_you": ["3-5 bullets, max 30 words each: concrete things the reader should do"],
  "dont_copy": ["max 3 bullets, max 25 words each"],
  "re_judged": [{{"permalink": "...", "was": "top", "now": "middle", "why": "max 15 words"}}]
}}"""


def kind(p):
    if p.get("type") == "Video" or p.get("productType") == "clips":
        return "reel"
    return "carousel" if p.get("type") == "Sidecar" else "photo"


def set_run(con, handle, **cols):
    con.execute("insert into creator_breakdown (handle, status, started_at) values (?, 'running', ?) on conflict (handle) do nothing", (handle, now()))
    sets = ", ".join(f"{k}=?" for k in cols)
    con.execute(f"update creator_breakdown set {sets} where handle=?", (*cols.values(), handle))
    con.commit()


def watch_post(gemini_key, handle, p, tmp):
    link = canon(p["url"])
    context = (f"\n\nWhat Instagram shows (context): {views_of(p) or 'n/a'} views, {p.get('likesCount')} likes, "
               f"{p.get('commentsCount')} comments, posted {(p.get('timestamp') or '')[:10]}. "
               f"Caption: {json.dumps((p.get('caption') or '')[:2000])}")
    text = {"text": POST_PROMPT.format(handle=handle) + context}
    code = link.rstrip("/").split("/")[-1]
    video = p.get("videoUrl") if kind(p) == "reel" else None
    path = os.path.join(tmp, code + (".mp4" if video else ".jpg"))
    try:
        if video:
            download(video, path)
            info = gemini_upload(gemini_key, path)
            try:
                return gemini_json(gemini_key, [video_part(info), text])[:2]
            finally:
                gemini_delete(gemini_key, info)
        if not p.get("displayUrl"):
            raise RuntimeError("no image or video for this post")
        download(p["displayUrl"], path)
        data = base64.b64encode(open(path, "rb").read()).decode()
        return gemini_json(gemini_key, [{"inline_data": {"mime_type": "image/jpeg", "data": data}}, text])[:2]
    finally:
        if os.path.exists(path):
            os.remove(path)


def strategy(handle, prof, rows):
    profile = {"name": prof.get("fullName"), "bio": prof.get("biography"), "website": prof.get("externalUrl"),
               "followers": prof.get("followersCount"), "posts": prof.get("postsCount")}
    posts_ = [{"permalink": r[0], "posted": (r[1] or "")[:10], "kind": r[2], "views": r[3], "likes": r[4],
               "comments": r[5], "caption": (r[6] or "")[:600], "watched": json.loads(r[7])} for r in rows]
    me = profile_text()
    reader = (f"The reader is the person who runs this dashboard. Who they are and who their content is for, in their own words:\n{me}"
              if me else "The reader makes short-form content in a similar space (they have not filled in profile/me.md yet, so keep advice general).")
    words = [w.upper() for w in config().get("commentWords", [])]
    comment_rule = (f"- The reader's comment automation only answers the words {', '.join(words)}, so any comment-keyword advice must use one of those.\n"
                    if words else "")
    prompt = (STRATEGY_PROMPT.format(handle=handle, n=len(posts_), reader=reader, comment_rule=comment_rule)
              + "\n\nPROFILE\n" + json.dumps(profile, ensure_ascii=False)
              + "\n\nPOSTS (newest first)\n" + json.dumps(posts_, ensure_ascii=False))
    return claude_json(prompt)


def run(handle, a, k, con):
    handle = handle.lstrip("@").lower()
    print(f"@{handle}")
    set_run(con, handle, status="running", step="Pulling posts", error=None, started_at=now(), finished_at=None)
    prof = profiles(k["APIFY_API_TOKEN"], [handle]).get(handle)
    if not prof:
        raise RuntimeError("Apify found no such account (or it is private)")
    items = posts(k["APIFY_API_TOKEN"], [handle], a.limit).get(handle, [])
    set_run(con, handle, posts=len(items), bio=prof.get("biography"), website=prof.get("externalUrl"),
            followers=prof.get("followersCount"))
    print(f"  Apify: {len(items)} posts")
    for p in items:
        con.execute("""insert into creator_posts (permalink, handle, posted_at, kind, views, likes, comments, caption, status)
                       values (?,?,?,?,?,?,?,?, 'waiting')
                       on conflict (permalink) do update set views=excluded.views, likes=excluded.likes,
                         comments=excluded.comments, caption=excluded.caption""",
                    (canon(p["url"]), handle, p.get("timestamp"), kind(p), views_of(p), p.get("likesCount"),
                     p.get("commentsCount"), p.get("caption")))
    con.commit()
    done = {r[0] for r in con.execute("select permalink from creator_posts where handle=? and status='done'", (handle,))}
    todo = [p for p in items if a.fresh or canon(p["url"]) not in done]
    tmp = tempfile.mkdtemp()
    count = {"n": len(items) - len(todo)}

    def one(p):
        try:
            result, usage = watch_post(k["GEMINI_API_KEY"], handle, p, tmp)
            return canon(p["url"]), result, usage, None
        except Exception as e:
            return canon(p["url"]), None, None, str(e)[:500]

    set_run(con, handle, step=f"Gemini watching {len(todo)} posts", watched=count["n"])
    with ThreadPoolExecutor(a.workers) as pool:
        for link, result, usage, err in pool.map(one, todo):
            code = link.rstrip("/").split("/")[-1]
            if err:
                con.execute("update creator_posts set status='failed', error=? where permalink=?", (err, link))
                print(f"  {code}: failed: {err}")
            else:
                con.execute("update creator_posts set status='done', result=?, usage=?, error=null, watched_at=? where permalink=?",
                            (json.dumps(result, ensure_ascii=False), json.dumps(usage), now(), link))
                count["n"] += 1
                print(f"  {code}: {result.get('funnel_stage')}")
            con.commit()
            set_run(con, handle, watched=count["n"])

    links = [canon(p["url"]) for p in items]
    rows = con.execute(f"""select permalink, posted_at, kind, views, likes, comments, caption, result from creator_posts
                           where status='done' and permalink in ({','.join('?' * len(links))}) order by posted_at desc""",
                       links).fetchall() if links else []
    if len(rows) < max(5, len(items) // 2):
        raise RuntimeError(f"Only {len(rows)} of {len(items)} posts could be watched")
    set_run(con, handle, step="Claude writing the strategy")
    print("  Claude: writing the strategy")
    result = strategy(handle, prof, rows)
    # numbers from the data, not the model's arithmetic
    for stage in ("top", "middle", "bottom"):
        tagged = [r for r in rows if json.loads(r[7]).get("funnel_stage") == stage]
        views = [r[3] for r in tagged if r[3]]
        s = result.setdefault("funnel", {}).setdefault(stage, {})
        s.update(posts=len(tagged), share=round(len(tagged) / len(rows), 2), median_views=int(median(views)) if views else None)
    set_run(con, handle, status="done", step=None, result=json.dumps(result, ensure_ascii=False), model="claude-code",
            finished_at=now())
    print(f"  done: {result.get('one_line')}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("handles", nargs="+")
    ap.add_argument("--limit", type=int, default=30)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--fresh", action="store_true", help="watch every post again")
    a = ap.parse_args()
    k = keys()
    need(k, "APIFY_API_TOKEN")
    need(k, "GEMINI_API_KEY")
    con = db()
    failed = 0
    for h in a.handles:
        try:
            run(h, a, k, con)
        except (Exception, SystemExit) as e:
            print(f"  failed: {e}")
            set_run(con, h.lstrip("@").lower(), status="failed", step=None, error=str(e)[:500], finished_at=now())
            failed += 1
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
