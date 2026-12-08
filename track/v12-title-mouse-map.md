# v12 — Title screen mouse fix + Journey card world map

Branch: `fix/title-mouse-map`

## Problems

1. **Menu mouse input unreliable.** Explicit hit areas were declared as
   `Rectangle(-w/2, -h/2, w, h)`, but Phaser's hit test adds the object's
   `displayOrigin` (half width/height) to the test point — so every clickable
   region was shifted up-left by half its size. Buttons and the Journey card
   had dead zones on their right/bottom halves: hover highlight and click
   selection failed there.
2. **Journey card didn't resemble the world map.** It was a flat green panel
   with generic dots; the new island world map (`feature/world-map`) looks
   nothing like it.

## Changes

- `src/ui/Button.ts`, `src/scenes/BootScene.ts` — hit areas changed to
  `Rectangle(0, 0, w, h)` (local top-left origin; Phaser adds `displayOrigin`
  itself). Now the full button/card bounds are clickable and hoverable.
- `src/scenes/BootScene.ts` — `buildJourneyCard()` rebuilt as a miniature of
  `LevelSelectScene`'s island chart:
  - sea background with wave glints
  - one organic blob island per world (sand rim, zone-coloured grass,
    coastline stroke, tiny trees) via a local `blobPoints()` helper
  - level pins (gold = unlocked, grey + fog puff = locked) strung on a dotted
    path in journey order
  - teal ring marking the level the player is currently on
  - fog overlay on worlds with nothing unlocked
  - card height 250 → 270 to fit the map

## Verified

- Playwright sweep across full extents of every menu button, the gear zone,
  and the Journey card: `gameobjectover` fires across the whole area, clicks
  navigate correctly (Play/card → LevelSelect), zero page errors.
- `npm run typecheck` clean, `npm test` 25/25 pass.
