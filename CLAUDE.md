# Content Hub

A local dashboard for making short-form content with Claude: a board for your content stages, research that finds
reels beating their creator's usual views, a Gemini watch of any reel, creator breakdowns, and a Write my script
button. Runs on this Mac at http://localhost:4300. Nothing is hosted; your keys and data stay here.

First time: run the `setup` skill (`/setup`).

## Where things are

| What | Where |
|---|---|
| Board stages, hub name, comment words, outlier threshold | `content.config.json` (skill: `change-stages`) |
| Who you are, your voice (every prompt reads these) | `profile/me.md`, `profile/voice.md` |
| Creators you watch | `creators.txt` (or the Research page) |
| Script rules (the Write my script button runs this) | `.claude/skills/script-reel/SKILL.md` |
| Formats a script can use | `references/formats.md` |
| The Playbook page | `playbook.md` (skill: `playbook`) |
| Connections (Apify, Gemini, Groq, Claude) | `lib/connections/*.ts` (skill: `add-connection`) |
| Keys | `.env.local`, written by the Connections page. Never commit it, never print a key. |
| Research jobs (Python, no packages) | `research/scan.py`, `watch.py`, `creator_breakdown.py`, plus the reports |
| All data | `data/` (`research.db`, thumbnails, reports, logs). Not in git. |

## How it works
- **Scan** (Research page): Apify pulls each creator's latest posts; reels at `outlierMultiple`× their usual views
  are kept, transcribed by Groq, and the hook and format reports are rebuilt.
- **Save a reel**: adds a card to the first stage and starts the Gemini watch (a shot-by-shot breakdown).
- **Creators page → Analyse**: Gemini tags every recent post's funnel stage; Claude Code writes their strategy.
- **Write my script** (card drawer): runs `claude -p` here with the script-reel skill and saves the answer to the card.
- Background jobs log to `data/logs/` and show under Recent jobs on the Connections page.

## Moving cards from other tools
```bash
curl -s localhost:4300/api/pipeline                                   # stages and every card
curl -s -X POST localhost:4300/api/pipeline -H 'content-type: application/json' -d '{"title":"My idea","note":"..."}'
curl -s -X PATCH localhost:4300/api/pipeline/12 -H 'content-type: application/json' -d '{"stage":"edited"}'
```
PATCH takes `stage`, `title`, `note`, `script`, `goal` (top/middle/bottom), `scriptMode` (idea/remake), `postedUrl`.
Use `"stage":"dropped"` to drop a card.

## Rules for Claude in this repo
- Change how scripts are written in the script-reel skill, not in code.
- Keep the look: colours and glass live in `app/globals.css` (`:root[data-theme='hq']`), page styles next to each
  component. Reuse the `G*` components in `components/g`.
- After a code change: `npm run typecheck`, then check the page in the browser.
- Data questions: read `data/research.db` with `sqlite3 -readonly`.
