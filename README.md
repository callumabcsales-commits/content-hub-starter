# Content Hub

A dashboard for making short-form content with Claude, on your own Mac.

- **Board**: your content stages (you choose them: 4, 5, whatever fits). Add ideas, move cards, and press
  **Write my script** to have Claude write a script in your voice.
- **Research**: watch the creators in your niche. It finds the reels that beat each creator's usual views
  (outliers) and transcribes them.
- **Gemini watch**: save any outlier and Gemini watches it frame by frame: the hook, every shot, the assets, the
  edit, and what you must match to recreate it.
- **Creators**: a full breakdown of any creator: who they sell to, their funnel, hooks and formats that work, and
  what you should steal.
- **Playbook**: the patterns behind what's working in your niche.
- **Connections**: paste your keys, see what's connected, add your own tools.

## You need
- A Mac (Linux works too) with **Node 20+**, **Python 3** and **ffmpeg** (`brew install ffmpeg`)
- **Claude Code**, signed in: `npm install -g @anthropic-ai/claude-code`, then run `claude` once
- Free or cheap accounts: **Apify** (Instagram data), **Gemini** (watching video, Google AI Studio), **Groq**
  (transcripts, free plan is enough)

## Start
```bash
git clone <this repo> content-hub
cd content-hub
npm install
npm run dev
```
Open http://localhost:4300. Then, in the same folder, start Claude Code and type `/setup`. It asks who you are and
who your content is for, sets up your stages and creators, and walks you through the keys.

`npm run doctor` checks everything is in place.

## Make it yours
| Change | How |
|---|---|
| Your stages | `content.config.json`, or ask Claude ("I have 4 stages: …"), skill `change-stages` |
| How scripts are written | `.claude/skills/script-reel/SKILL.md` |
| Who you are, your voice | `profile/me.md`, `profile/voice.md` |
| Formats | `references/formats.md` |
| Another tool (ElevenLabs, a scheduler, your editor…) | ask Claude "connect X", skill `add-connection` |
| Move a card from another tool (e.g. your editing setup) | `curl -X PATCH localhost:4300/api/pipeline/<id> -d '{"stage":"edited"}' -H 'content-type: application/json'` |

## Costs (roughly)
- **Apify**: about $2–3 per 1,000 Instagram posts pulled. A scan of 10 creators at 40 posts each is about $1.
  The free plan includes $5 of credit a month.
- **Gemini**: a few cents per reel watched; a creator breakdown (30 posts) is well under $1. AI Studio has a free tier.
- **Groq**: transcripts, free plan.
- **Claude**: scripts and creator strategies run on your Claude plan through Claude Code. No API key.

## Your data
Everything lives in `data/` (the research database, thumbnails, reports, logs) and your keys in `.env.local`.
Neither goes to git.
