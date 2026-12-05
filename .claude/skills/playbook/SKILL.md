---
name: playbook
description: >-
  Writes playbook.md, the Playbook page: the patterns behind reels that took off in the user's niche (topics,
  hooks, formats), from the scan data. Tags each outlier reel's topic into data/topics.json first. Use on
  "update my playbook", "what's working", "/playbook", or after a scan adds many new outliers.
---

# playbook

Turn the research into a short page the user can act on. The Playbook page shows `playbook.md` plus three reports.

## 1. Refresh the free reports

```bash
python3 research/hook_patterns.py
python3 research/format_finder.py
```

## 2. Tag topics → `data/topics.json`

A topic is the viewer's problem the reel speaks to (not the hook, not the format). List the untagged outliers:

```bash
python3 research/topic_buckets.py --untagged
```

Read each opening line (and the transcript if unclear: `sqlite3 -readonly data/research.db "select transcript from
reels where permalink='<link>'"`). Keep 8 to 15 topics, named as the viewer would say them ("can't get views",
"no time to edit"). Write or update `data/topics.json`:

```json
{ "topics": { "cant-get-views": "Posting but nobody watches" },
  "reels": { "https://www.instagram.com/p/CODE/": "cant-get-views" } }
```

Music-only reels and promos get `"unclear"`. Then run `python3 research/topic_buckets.py`.

## 3. Write `playbook.md` (repo root)

Read `data/topic-buckets.md`, `data/hook-patterns.md`, `data/format-finder.md` and `profile/me.md`. Write:

- **What works here**, 3 to 6 bullets. Each leads with the pattern, then the proof (how many creators, the median
  multiple, one example link). A pattern needs 3+ creators to count as proven; fewer is "worth testing".
- **Topics to own**: the proven topics that fit what the user sells and can prove.
- **Hooks to use**: the top 3 hook patterns, each with one real opening line from the data.
- **Formats with room**: the "open lane" formats from the format finder.
- **Skip**: what's crowded or doesn't fit them.

Plain words, short. Date it at the top. Never invent a number: every figure comes from the reports.
