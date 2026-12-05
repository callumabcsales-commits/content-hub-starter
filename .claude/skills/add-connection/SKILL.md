---
name: add-connection
description: >-
  Adds a new service to the Connections page (for example ElevenLabs, OpenAI, Notion, a scheduler, an editing
  tool) so its key is saved and checked like the others, and wires it into whatever should use it. Use on
  "connect X", "add X to connections", "I use X too".
---

# add-connection

A connection is one file in `lib/connections/`. The Connections page lists every file registered in
`lib/connections/index.ts`, shows a password box per key, saves keys to `.env.local` and runs the file's check.

1. Ask what the service is for in their workflow, in one line. Find its API docs: where the key lives, and a
   free, read-only call that proves a key works (a "me", "account" or "list models" endpoint).
2. Copy `lib/connections/_template.ts` to `lib/connections/<id>.ts` (id: lowercase, no spaces). Fill in `id`,
   `name`, `what`, `keys` (env names in CAPS_WITH_UNDERSCORES, plus where to find each), `usedBy`, `required:
   false`, and the `check`. The check must never cost money or change anything.
3. Add it to the list in `lib/connections/index.ts`.
4. `npm run typecheck`, then open http://localhost:4300/connections: the new card shows. Ask the user to paste the
   key there (never in chat) and confirm it says Connected.
5. If something should use it, wire it in:
   - From a research script (Python): `keys()` in `research/common.py` returns every saved key; use
     `need(k, "NAME")` so a missing key gives a clear message.
   - From the app (TypeScript): `readEnv()` from `lib/env.ts`, server side only. Never send a key to the browser.
6. Say what was added and where it's used, in two lines.
