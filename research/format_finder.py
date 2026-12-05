#!/usr/bin/env python3
"""
format_finder.py - which reel formats get views, and which are crowded.

  python3 research/format_finder.py                      # all outliers, medians
  python3 research/format_finder.py --days 60            # only reels posted in the last 60 days
  python3 research/format_finder.py --mean               # averages instead of medians

The idea: plot views against how often a format is posted. A format with high views that few people post is worth testing first.

Here:
- format    = the hook pattern of each outlier reel (table hook_patterns, from hook_patterns.py).
- views     = median (or mean) views of the outlier reels in that format, plus their median multiple
              (views / the creator's own median).
- crowded   = how often the tracked creators post it: outlier reels in that format per week across the sample,
              and how many creators use it.
- lane      = open (views above the middle, crowding below), proven but busy, quiet, or crowded.

Read-only: opens research.db in read-only mode and writes nothing to it. Free (no API calls).
Caveat: the sample is the tracked creators' outliers only (2x+ their median), so "crowded" means crowded among
reels that worked, not among everything posted. Small groups (under 3 reels) are marked thin.
"""
import argparse, os, sqlite3, statistics
from datetime import datetime, timedelta, timezone

import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, DB, db as ensure_db  # noqa: E402


def parse(ts):
    return datetime.strptime(ts[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)


def fmt_n(n):
    return f"{n / 1e6:.1f}M" if n >= 1e6 else f"{n / 1e3:.0f}K" if n >= 1e3 else f"{n:.0f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=DB)
    ap.add_argument("--days", type=int, default=0, help="only reels posted in the last N days (0 = all)")
    ap.add_argument("--mean", action="store_true", help="use averages instead of medians for views")
    ap.add_argument("--out", default=os.path.join(DATA, "format-finder.md"))
    args = ap.parse_args()
    ensure_db().close()  # creates the tables on a fresh install

    con = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    rows = con.execute("""select h.pattern, r.handle, r.views, r.multiple, r.posted_at, r.permalink, h.opening
                          from hook_patterns h join reels r using (permalink)
                          where r.views is not null and r.posted_at is not null""").fetchall()
    con.close()
    if args.days:
        cut = datetime.now(timezone.utc) - timedelta(days=args.days)
        rows = [r for r in rows if parse(r[4]) >= cut]
    if not rows:
        print("No outlier reels with a hook pattern in that window. Run hook_patterns.py after a scan.")
        return 1

    dates = [parse(r[4]) for r in rows]
    weeks = max((max(dates) - min(dates)).days / 7, 1)
    avg = statistics.mean if args.mean else statistics.median
    label = "Mean" if args.mean else "Median"

    groups = {}
    for p, *rest in rows:
        groups.setdefault(p, []).append(rest)
    out = []
    for p, rs in groups.items():
        views = avg(r[1] for r in rs)
        per_week = len(rs) / weeks
        best = max(rs, key=lambda r: r[2])
        out.append(dict(pattern=p, n=len(rs), creators=len({r[0] for r in rs}), views=views,
                        mult=statistics.median(r[2] for r in rs), per_week=per_week,
                        score=views / per_week, best=best))
    mid_views = statistics.median(o["views"] for o in out)
    mid_week = statistics.median(o["per_week"] for o in out)
    for o in out:
        hi, busy = o["views"] >= mid_views, o["per_week"] > mid_week
        o["lane"] = ("proven but busy" if busy else "open lane") if hi else ("crowded" if busy else "quiet")
        if o["n"] < 3:
            o["lane"] += " (thin)"
    out.sort(key=lambda o: -o["score"])

    L = [f"# Format finder ({datetime.now().date().isoformat()})", "",
         f"Written by `research/format_finder.py` from `research.db` (read-only). {len(rows)} outlier reels "
         f"from {len({r[1] for r in rows})} creators, {min(dates).date()} to {max(dates).date()} ({weeks:.0f} weeks)"
         + (f", last {args.days} days" if args.days else "") + ". Format = hook pattern (`hook_patterns`). "
         "Crowded = outlier reels in that format per week across the tracked creators. Ranked by views per weekly "
         "post: high views that few people post come first. Suggestions to test, not rules.", "",
         f"| Format | Lane | {label} views | Median multiple | Posts / week | Creators | Reels | Best example |",
         "|---|---|---|---|---|---|---|---|"]
    for o in out:
        b = o["best"]
        L.append(f"| {o['pattern']} | {o['lane']} | {fmt_n(o['views'])} | {o['mult']:.1f}x | {o['per_week']:.2f} | "
                 f"{o['creators']} | {o['n']} | [@{b[0]}, {b[2]:.0f}x]({b[4]}) \"{(b[5] or '')[:60]}\" |")
    L += ["", f"Middle line: {fmt_n(mid_views)} views, {mid_week:.2f} posts a week. "
          "Open lane = above the views line and at or below the posting line. "
          "Thin = fewer than 3 reels, so one hit can carry it. "
          "Run with `--mean` to compare averages, `--days 60` for recent only.", ""]
    open(args.out, "w").write("\n".join(L))
    print("\n".join(L))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
