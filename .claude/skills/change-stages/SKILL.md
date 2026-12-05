---
name: change-stages
description: >-
  Changes the content board's stages (add, remove, rename, reorder) in content.config.json without losing cards.
  Use on "add a stage", "rename Filmed to Recorded", "I have 4 stages not 5", "change my board".
---

# change-stages

The board's columns come from `stages` in `content.config.json`; the page reads it on every load, so no restart.

- **Rename:** change `label`, keep `id`. Cards keep their place.
- **Add:** a new object with a fresh `id` (lowercase letters, numbers, dashes), `label`, and a short `hint`.
- **Reorder:** move the objects. The first stage is where new cards land.
- **Remove:** first move its cards. List them and move them to the stage the user picks:
  ```bash
  curl -s localhost:4300/api/pipeline | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{for(const c of JSON.parse(d).cards)if(c.stage==='<old-id>')console.log(c.id,c.title)})"
  curl -s -X PATCH localhost:4300/api/pipeline/<card-id> -H 'content-type: application/json' -d '{"stage":"<new-id>"}'
  ```
  Then delete the stage. A card left on a removed stage shows in the first column, flagged, so nothing is lost.

Rules the app checks: 2 to 10 stages, unique ids. After editing, reload http://localhost:4300/pipeline and confirm
the columns.
