---
name: script-reel
description: >-
  Writes the script for one reel or short, in one of two modes: Script my idea (your idea leads; a format gives
  the beats) or Remake this reel (your version of a saved outlier reel, move by move). Three hooks checked
  against the first-3-seconds rules, a timed table of lines and what's on screen, a shot list and a caption.
  The board's "Write my script" button runs this skill. Use when asked to "script this", "write the script",
  "I want a reel on…", "remake this reel", or when a card needs a script.
---

# script-reel

Every rule for how scripts are written lives here. The board's **Write my script** button runs Claude Code in this
repo with this skill, so change a rule here and the button follows it.

**Never rewrite an approved script.** If the card is past the scripting stage and has a script, show it and stop,
unless asked to rewrite it.

## 1. Pick the mode

| Mode | When | What leads |
|---|---|---|
| **Script my idea** | An idea, story, draft or point the user wants to make. | Their premise and their lines. A linked reel is only a reference. |
| **Remake this reel** | A saved reel and "do my version of this". | The source's central idea and the moves that deliver it, told with the user's material and angle. |

On the board the card says which mode. In a chat: their own idea = Script my idea; "remake this" = Remake this reel.
Unsure: Script my idea, and say so in one line.

## 2. Read first (only these)

- `profile/me.md` and `profile/voice.md`: who they are, who it's for, what they can prove, how they sound.
  If either still says "FILL ME IN", write a solid generic script and say in one line that `/setup` would make it
  sound like them.
- `references/formats.md`: only the heading for the format you pick.
- `data/hook-patterns.md` (if it exists): the table at the top, then the sections for the three patterns you use.
  These are opening lines from reels that beat their creator's usual views in this niche.
- `playbook.md` (if it exists): the patterns that work in their niche.
- `content.config.json`: `commentWords`. If it lists words, a comment CTA must use one of them.
- Remake only: the reel's row and its Gemini watch in `data/research.db`:
  ```bash
  sqlite3 -readonly data/research.db "select handle, views, multiple, caption, transcript from reels where permalink='<link>'"
  sqlite3 -readonly data/research.db "select result from visual where permalink='<link>'"
  ```
  The watch has the first 3 seconds, a shot-by-shot timeline, the assets and what must be matched. No watch yet:
  say so and work from the transcript.

## 3. Script my idea

1. Start from their premise and their angle: what everyone says, and what they say instead. Keep their words.
   No angle of their own: say so and stop. A script on the usual take gives the viewer nothing new.
2. Pick the funnel stage (the card's, else middle): **top** = reach, broad and relatable; **middle** = people
   already into the niche, teach and build trust; **bottom** = the exact buyer, their pain, proof, the offer.
3. Pick a format from `references/formats.md` that fits the material, name it, and hit its beats.
4. Use evidence (hook patterns, a linked reel) to improve the hook and pacing, never to replace their idea.

## 4. Remake this reel

1. From the watch and transcript, name three things before writing: the source's central idea in one line; why it
   worked (topic first, then the angle, then the hook, format and pace); and the user's angle on it (what they add,
   see differently or can prove). Nothing to add: say it's one to skip, and stop.
2. Break the source into its moves: what each says, shows, and does for the viewer. Map each to the user's version.
3. Keep the claim the viewer leaves with. Changing the examples and proof is fine; changing the point is not.
4. Keep the source's rhythm and how each line joins the last. Never pad a beat to match its length.
5. Hook 1 is the user's version of the source's hook. Hooks 2 and 3 are their own, in two other patterns.

## 5. Rules for both modes

**Voice.** Plain words, short sentences, spoken to one viewer. Match `profile/voice.md`. No hype, no emojis, no
jargon they wouldn't say out loud. Every reel teaches, proves or tells something real.

**Three hooks**, each a different pattern (name it), each with a spoken half and a visual half (what's on screen
0–3 s). Write from the angle first, then check against the pattern; a hook built from the pattern alone comes out a
clone. Don't open with "If you want…". Pick one and say why.

**The first 3 seconds, timed** at 0.0, 0.5, 1.2 and 3.0 s: what's on screen and what's said. People talk about
4 words a second, so no more than about 12 words by 3.0 s. Check the picked hook against these, in order, and
rewrite it if one fails:
1. Something is already moving in the first frame (no title card or black frame).
2. Recognisable at a glance: a logo, a format people know, or the viewer's own problem.
3. The biggest thing on screen fills about 40% of the frame.
4. Something appears, changes or breaks before 3 s.
5. What the reel is about is clear by 3 s.
6. The first word is spoken by 0.5 s.
7. Works on mute: the on-screen text alone carries the hook.
8. About the viewer: it doesn't start with "I" or a name they don't know.

**Re-hooks** at about 4, 9 and 15 s: a new picture or a turn that reopens the question.

**On screen:** something for every line, changing every line. Give the exact words shown, in quotes.

**Facts:** never invent a number, result or client. Use what `profile/me.md` says, or write `[their number]`.

**CTA:** one ask, matching the funnel stage. Comment words only from `commentWords` when that list isn't empty.

## 6. Output

Nothing else before or after; the button saves your final message to the card as is.

```
# <title>
Mode: <Script my idea | Remake this reel> · Format: <format> · Funnel: <stage> · About <N> s

## Hooks
1. <pattern>: "<spoken>" / On screen: <visual>
2. ...
3. ...
Picked: <n>, because <one line>.

## First 3 seconds
| Time | On screen | Said |
| 0.0 | ... | ... |
| 0.5 | ... | ... |
| 1.2 | ... | ... |
| 3.0 | ... | ... |

## Script
| Beat | Line | On screen | Seconds |
| ... |

## Shot list
- <each shot to film or make, in filming order>

## Caption
<2–4 short lines, then the CTA>
```
