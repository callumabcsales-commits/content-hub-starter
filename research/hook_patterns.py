#!/usr/bin/env python3
"""
Hook patterns: group the opening lines of the transcribed outlier reels by hook pattern.

  python3 research/hook_patterns.py      writes data/hook-patterns.md

For every reel with status 'transcribed':
- opening line = what is said in the first ~3 s (transcript segments starting before 3.0 s);
  for music-only reels (song lyrics, "Outro Music", ".") it is line 1 of the caption instead.
- pattern = one of the hook patterns below, by simple word rules (first match wins). Free: no model call.
- why = why it worked, copied from data we already hold (reels.hook_why and
  the Gemini watch in `visual`), plus the signals in the line itself (number, named brand, money...).

Writes table `hook_patterns` (rebuilt each run; no other table is touched) and a markdown summary
that the playbook skill reads. The scanner keeps reels at 2x and up; 3x and up are marked.
"""
import argparse, json, os, re, sqlite3, statistics
from collections import defaultdict
from datetime import date

import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import DATA, DB, db as ensure_db, config  # noqa: E402

# Order matters: the first pattern whose rule matches wins.
PATTERNS = [
    ("comparison", "Two things side by side: X vs Y, the difference between, better than.",
     r"\bvs\.?\b|versus|difference between|better than|against \d+|side by side|this one's .* and this one|two groups"),
    ("listicle", "A count or a run of named items: 5 repos, 10 styles, three files.",
     r"^(these are |here are )?(\d+|three|four|five|six|seven|ten)\s+(insane\s+|free\s+|claude\s+)?(things|ways|tools|repos|github|files|styles|apps|skills|steps|commands|edits)\b"
     r"|these are the (\d+|three|five|ten) |^([\w' ]+,\s*){4,}"),
    ("dialogue-skit", "A line said to someone (often Claude) as the start of a scene.",
     r"^(ugh,? )?claude[,!]|^i love you|^thank you"),
    ("warning", "Tells the viewer to stop or not do something, or that they are being hurt.",
     r"^(stop|don't|do not|never|please stop|quit)\b|being lied to|making .* slower|is killing|rumou?rs are true|pays to read|sign of low"),
    ("newsjack", "Something just happened: X just dropped, released, killed, revealed, built.",
     r"\bjust (dropped|released|killed|put|built|revealed|destroyed|made|launched|edited)|\b\d+ ai agents\b|^(researchers|anthropic|openai|the nsa)\b"
     r"|were told|performed|^(a|the) (former )?\w+ (consultant|engineer|founder|researcher)"),
    ("result-proof", "Leads with a result the creator (or someone named) got, usually a number.",
     r"(got me|took me|helped me get|from 0 to|\bmakes \$|\bmade \$|generated|dropped \$|\$[\d,]+|\d[\d,]* (followers|orders|views|website visitors)"
     r"|million a year|thousand a day|pull(ing|ed) in .*(million|views)|people bought)"),
    ("time-bound", "Promises speed: in one night, overnight, in one click, in 3 days.",
     r"in (one|a single|1) (night|day|click|update|command)|overnight|in \d+ (days|minutes|hours|seconds)|in under|this week"),
    ("contrarian", "Says the opposite of what the niche believes.",
     r"do not want|don't want|biggest waste|is dead|is a myth|\blarp|i don't think you should|overrated|i was wrong|stop building"
     r"|you should not|i don't pay|it's not because|every .* i've tried"),
    ("secret-gap", "Opens a gap between what most people know and what the creator knows.",
     r"nobody knows|no one knows|most people|everyone else|everyone's|everybody's|weird trick|secret|huge gap|slept on|hidden|"
     r"most founders|biggest problem|almost nobody|very easy to"),
    ("how-to", "Promises to show how it's done.",
     r"^this is how|^how to\b|(show you|here's|learn) how|i'm going to show you|this is exactly what i'd do|fastest way|^you can (go|now|just)"),
    ("question", "Asks the viewer a question they want answered.",
     r"\?"),
    ("story", "Starts a personal story: a year ago, I used to, I run, I was about to.",
     r"^(a year ago|yesterday|hey,? i'm|i used to|i run|i was about to|i showered|i get embarrassed|today i|last week|so i made|my agency|my wife|this is my|"
     r"it only takes one|so you might know me|hey,? i'm|this submariner|at some point)"),
    ("call-out", "Names the viewer: if you're an X, listen up.",
     r"^if you('re| need| have)|you know who you are|listen up"),
    ("curiosity-tease", "Shows or names something remarkable without saying what it is yet.",
     r"^this is (one of|what it looks like|the only|pretty much)|what if|check this out|insane|ridiculous|can't believe|plot|"
     r"^(this|these) .* (repo|skill|app|system)|i didn't edit|i've built|i've automated|i have once again built|i just made"
     r"|not the only thing|edited this|^oh my god|could be a problem"),
]
FALLBACK = ("plain", "A plain statement with no hook device.")

BRANDS = r"\b(claude|anthropic|openai|chatgpt|chachipt|gpt|github|minecraft|mckinsey|shopify|notion|apple|meta|google|microsoft|" \
         r"figma|grok|fable|opus|higgsfield|nsa|pocket fm|vercel|versal|bersel|stripe|bali|garmin)\b"
SIGNALS = [
    ("number", r"\d|\b(one|two|three|five|ten|fifty|hundred|thousand|million)\b"),
    ("named brand or person", BRANDS),
    ("money", r"\$|\bmillion\b|\bk\b|\bmoney\b|budget"),
    ("before/after", r"used to|a year ago|until|now\b|later"),
    ("taboo or edge", r"pooped|fuck|lied|embarrass|dumber|destroy|killed|scared|dying|death|brain surgery|ridiculous"),
    ("first person", r"^i\b|^i'|\bmy\b"),
]


def opening_line(segments, caption, transcript):
    """Return (line, source). Music-only reels fall back to caption line 1."""
    line = ""
    try:
        segs = json.loads(segments) if segments else []
    except ValueError:
        segs = []
    if segs:
        early = [s["text"].strip() for s in segs if s.get("start", 99) < 3.0]
        line = " ".join(early) or segs[0]["text"].strip()
    elif transcript:
        line = " ".join(transcript.split()[:15])
    return line, "transcript"


def classify(line):
    t = line.strip().lower().replace("\u2019", "'")
    for name, _desc, rule in PATTERNS:
        if re.search(rule, t):
            return name
    return FALLBACK[0]


def signals(line):
    t = line.lower()
    return [name for name, rule in SIGNALS if re.search(rule, t)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", default=DB)
    ap.add_argument("--out", default=os.path.join(DATA, "hook-patterns.md"))
    args = ap.parse_args()
    ensure_db().close()  # creates the tables on a fresh install

    breakdowns = {}  # optional extra "why" notes: {permalink: {"hook_why": ..., "format": ...}}
    extra = os.path.join(DATA, "breakdowns.json")
    if os.path.exists(extra):
        breakdowns = json.load(open(extra))
    db = sqlite3.connect(args.db)
    visual = {}
    for pl, res in db.execute("select permalink, result from visual where status='done'"):
        try:
            visual[pl] = json.loads(res).get("first_3_seconds", {}).get("why_the_thumb_stops", "")
        except (ValueError, AttributeError):
            pass

    rows = db.execute("""select permalink, handle, multiple, caption, transcript, segments, hook_why
                         from reels where status='transcribed' and multiple >= ?""", (float(config().get("research", {}).get("outlierMultiple", 2)),)).fetchall()

    # Music-only: the breakdown says so, the "opening" is said word for word by 2+ different creators
    # (a song), or it is 3 words or fewer.
    first = {pl: opening_line(seg, cap, tr)[0] for pl, _h, _m, cap, tr, seg, _w in rows}
    handles_per_line = defaultdict(set)
    for pl, h, *_ in rows:
        handles_per_line[first[pl].lower()].add(h)

    out = []
    for pl, handle, mult, cap, tr, seg, hook_why in rows:
        line, src = first[pl], "transcript"
        bd = breakdowns.get(pl, {})
        music = ("music-only" in (bd.get("format") or "")
                 or len(handles_per_line[line.lower()]) > 1
                 or len(re.findall(r"[a-zA-Z']+", line)) <= 3)
        if music:
            lines = [x.strip() for x in (cap or "").split("\n") if x.strip()]
            cap1 = next((x for x in lines if not re.match(r"(comment|drop|dm)\b|\S+\.(ai|com|io)\b|#", x, re.I)),
                        lines[0] if lines else "")
            line, src = (cap1, "caption line 1 (music-only reel)") if cap1 else (line, "transcript (music, no caption)")
        why = []
        if hook_why:
            why.append(("gemini watch", hook_why))
        elif bd.get("hook_why"):
            why.append(("breakdown", bd["hook_why"]))
        if visual.get(pl):
            why.append(("first 3 s", visual[pl]))
        out.append(dict(permalink=pl, handle=handle, multiple=mult, opening=line, opening_source=src,
                        pattern=classify(line), signals=", ".join(signals(line)),
                        why=" | ".join(f"{s}: {w}" for s, w in why), is_3x=1 if mult >= 3 else 0))

    db.execute("drop table if exists hook_patterns")
    db.execute("""create table hook_patterns (
        permalink text primary key, handle text, multiple real, opening text, opening_source text,
        pattern text, signals text, why text, is_3x integer, classified_at text)""")
    today = date.today().isoformat()
    db.executemany("insert into hook_patterns values (?,?,?,?,?,?,?,?,?,?)",
                   [(r["permalink"], r["handle"], r["multiple"], r["opening"], r["opening_source"], r["pattern"],
                     r["signals"], r["why"], r["is_3x"], today) for r in out])
    db.commit()

    # ---- markdown summary ----
    by = defaultdict(list)
    for r in out:
        by[r["pattern"]].append(r)
    desc = {n: d for n, d, _ in PATTERNS}
    desc[FALLBACK[0]] = FALLBACK[1]
    order = sorted(by, key=lambda p: (-statistics.median(r["multiple"] for r in by[p]), p))

    def fx(m):
        return f"{m:.0f}x" if m >= 10 else f"{m:.1f}x"

    L = [f"# Hook patterns in the outlier reels ({today})", "",
         f"Written by `research/hook_patterns.py` from `research.db` (table `hook_patterns`). "
         f"{len(out)} transcribed outlier reels from {len({r['handle'] for r in out})} creators. "
         "Every reel here beat its own creator's median by 2x or more (the scanner's floor); **3x+** are marked. "
         "Opening line = what is said in the first ~3 s, or caption line 1 for music-only reels. "
         "Patterns come from simple word rules (first match wins), so read the examples, not just the label.", "",
         "| Pattern | Reels | Creators | 3x+ | Median multiple | Best |",
         "|---|---|---|---|---|---|"]
    for p in order:
        rs = by[p]
        L.append(f"| {p} | {len(rs)} | {len({r['handle'] for r in rs})} | {sum(r['is_3x'] for r in rs)} | "
                 f"{fx(statistics.median(r['multiple'] for r in rs))} | {fx(max(r['multiple'] for r in rs))} |")
    L.append("")
    for p in order:
        rs = sorted(by[p], key=lambda r: -r["multiple"])
        L += [f"## {p}", desc[p], ""]
        for r in rs[:5]:
            mark = " **3x+**" if r["is_3x"] else ""
            L.append(f"- [\"{r['opening'][:140]}\"]({r['permalink']}): @{r['handle']}, {fx(r['multiple'])}{mark}"
                     + (f". Signals: {r['signals']}." if r["signals"] else "."))
            if r["why"]:
                L.append(f"  - Why it worked: {r['why'][:400]}")
        if len(rs) > 5:
            L.append(f"- …and {len(rs) - 5} more (query `hook_patterns`).")
        L.append("")
    open(args.out, "w").write("\n".join(L))
    print(f"{len(out)} reels -> table hook_patterns, summary {args.out}")
    for p in order:
        rs = by[p]
        print(f"{p:16} {len(rs):3} reels  {sum(r['is_3x'] for r in rs):3} at 3x+  median {statistics.median(r['multiple'] for r in rs):.1f}x")


if __name__ == "__main__":
    main()
