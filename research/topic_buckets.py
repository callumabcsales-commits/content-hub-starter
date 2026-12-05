#!/usr/bin/env python3
"""
topic_buckets.py - which viewer problems the outlier reels are about.

Hook patterns say how a reel opens. Topics say what problem the viewer thinks they have, which is what
decides how far a reel can travel (data picks the topic, creativity picks the angle).

A topic can't be found by word rules, so Claude tags each reel in a session and the tags live in
`data/topics.json` (the playbook skill writes it). This script joins them to the reels and writes
`data/topic-buckets.md`. It only reads research.db. A topic is proven at PROVEN_CREATORS or more creators,
the playbook's bar.

Usage
  python3 research/topic_buckets.py              # read topics.json, write topic-buckets.md
  python3 research/topic_buckets.py --untagged   # list outliers with no topic yet (opening lines), then stop
"""

import argparse
import json
import os
import sqlite3
import statistics
from collections import defaultdict
from datetime import date

import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, DB, db as ensure_db  # noqa: E402

TAGS = os.path.join(DATA, "topics.json")
OUT = os.path.join(DATA, "topic-buckets.md")
OUTLIER = 2.0
PROVEN_CREATORS = 3
UNCLEAR = "unclear"                       # music-only reels, promos: tagged so they stop showing as untagged


def fx(m):
    return f"{m:.0f}x" if m >= 10 else f"{m:.1f}x"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--untagged", action="store_true")
    args = ap.parse_args()
    ensure_db().close()  # creates the tables on a fresh install

    if not os.path.exists(TAGS):
        raise SystemExit("No data/topics.json yet. Ask Claude to run the playbook skill: it tags each reel's topic.")
    tags = json.load(open(TAGS, encoding="utf-8"))
    names, reel_topic = tags["topics"], tags["reels"]
    db = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    low = "low_engagement" if "low_engagement" in {r[1] for r in db.execute("pragma table_info(reels)")} else "0"
    rows = db.execute(f"""select permalink, handle, multiple,
                          replace(substr(coalesce(nullif(transcript,''), caption, ''), 1, 140), char(10), ' '),
                          coalesce({low}, 0) from reels where multiple >= ? order by multiple desc""",
                      (OUTLIER,)).fetchall()

    untagged = [r for r in rows if r[0] not in reel_topic]
    if args.untagged:
        for p, h, m, line, _ in untagged:
            print(f"{p} | @{h} | {fx(m)} | {line}")
        print(f"{len(untagged)} outliers with no topic")
        return
    unknown = sorted({t for t in reel_topic.values() if t not in names and t != UNCLEAR})
    if unknown:
        raise SystemExit(f"topics.json: reels use topics with no entry under \"topics\": {unknown}")

    today = date.today().isoformat()

    by = defaultdict(list)
    for p, h, m, line, low_eng in rows:
        t = reel_topic.get(p)
        if t and t != UNCLEAR:
            by[t].append(dict(permalink=p, handle=h, multiple=m, line=line, low=low_eng))

    def creators(t):
        return len({r["handle"] for r in by[t]})

    def med(t):
        return statistics.median(r["multiple"] for r in by[t])

    order = sorted(by, key=lambda t: (creators(t) < PROVEN_CREATORS, -med(t), t))
    tagged = sum(len(v) for v in by.values())
    L = [f"# Topic buckets in the outlier reels ({today})", "",
         f"Written by `research/topic_buckets.py` from `topics.json` and `research.db`. {tagged} outlier "
         f"reels from {len({r['handle'] for v in by.values() for r in v})} creators, each tagged with the problem "
         "the viewer thinks they have. Hook patterns say how a reel opens; this says what it is about. "
         f"**Proven** = {PROVEN_CREATORS} or more creators have an outlier on it. One creator's topic is their "
         "lane, not proof. Creators repost their own hits, so trust the creator count over the reel count. "
         "Low engagement = likes plus comments under 0.5% of views (the views may be paid).", "",
         "| Topic | The viewer's problem | Reels | Creators | 3x+ | Median multiple | Best | Proven |",
         "|---|---|---|---|---|---|---|---|"]
    for t in order:
        rs = by[t]
        L.append(f"| {t} | {names[t]} | {len(rs)} | {creators(t)} | {sum(r['multiple'] >= 3 for r in rs)} | "
                 f"{fx(med(t))} | {fx(max(r['multiple'] for r in rs))} | "
                 f"{'yes' if creators(t) >= PROVEN_CREATORS else 'no'} |")
    L.append("")
    if untagged:
        L += [f"{len(untagged)} outliers have no topic yet: `python3 topic_buckets.py --untagged`.", ""]
    for t in order:
        rs = sorted(by[t], key=lambda r: -r["multiple"])
        L += [f"## {t}", names[t], ""]
        for r in rs[:5]:
            L.append(f"- [\"{r['line'].strip()[:120]}\"]({r['permalink']}): @{r['handle']}, {fx(r['multiple'])}"
                     + (" (low engagement)" if r["low"] else ""))
        if len(rs) > 5:
            L.append(f"- …and {len(rs) - 5} more (in `topics.json`).")
        L.append("")
    open(OUT, "w", encoding="utf-8").write("\n".join(L))
    print(f"{tagged} reels -> {OUT};{len(untagged)} untagged")
    for t in order:
        print(f"{t:26} {len(by[t]):3} reels  {creators(t):2} creators  median {med(t):.1f}x")


if __name__ == "__main__":
    main()
