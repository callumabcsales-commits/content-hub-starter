---
name: setup
description: >-
  First-run setup for the content hub: interviews the user and writes their profile (who they are, who it's for,
  their voice), their board stages, comment words, the creators to watch, and walks them through connecting
  Apify, Gemini, Groq and Claude. Use on "/setup", "set this up", "set up my hub", or when profile/me.md still says
  FILL ME IN.
---

# setup

Get the hub working for this person in one sitting. Ask a few questions at a time, in plain words, and write the
files as you go. Show each file's result in two or three lines, not the whole file.

## 1. Check the machine

Run `npm run doctor`. It checks Node, Python, ffmpeg and Claude Code, and whether the app is running. Fix what it
flags (it prints the command). On a Mac without ffmpeg: `brew install ffmpeg`.

## 2. Who they are → `profile/me.md` and `profile/voice.md`

Ask, a few at a time: name and handle; what they do in one line; what they sell and to whom; who their content is
for (the one viewer and their problem in their words); what they can prove (results, numbers); what a viewer should
do after a reel; topics they post about and never post about.

For the voice, ask them to paste two or three of their own scripts, captions or transcripts. Write `voice.md` from
those: pace, words they use, words they never use, their best opening lines. Remove the "FILL ME IN" line from both
files when they're filled in: the research scripts skip a file that still has it.

## 3. Their board → `content.config.json`

Show the default stages (Idea → Scripted → Filmed → Edited → Posted) and ask how their content really moves.
Rules: 2 to 10 stages; each `id` is lowercase letters, numbers and dashes, never changed once cards use it (change
the `label` instead); the first stage is where new ideas and saved reels land. Set `name` to what they want the hub
called. If they run a comment automation ("comment GUIDE and I'll DM you"), put those words in `commentWords`;
otherwise leave it empty. Then validate:

```bash
node -e "require('./content.config.json')" && curl -s localhost:4300/api/pipeline | head -c 300
```

## 4. Creators to watch → `creators.txt`

Ask for 5 to 15 Instagram creators in their niche whose reels they'd like to learn from. One handle per line, no @.
More creators = more outliers but a higher Apify bill (see README, Costs).

## 5. Connections

Open http://localhost:4300/connections (start the app with `npm run dev` if it isn't running). For each card, walk
them through getting the key (the card says where) and pasting it. Keys go to `.env.local`, which never goes to git.
Never ask them to paste a key into the chat. Every card should say Connected. Claude Code is already connected if
this session is running.

## 6. First scan

On the Research page, press **Scan now**. It takes a few minutes per creator (transcripts are rate-limited on
Groq's free plan). When it's done, the outliers show; save one to the board and press **Write my script** to see the
whole loop. Then suggest running the `playbook` skill once there are 20+ outliers.
