# Track v9 — World map: island redesign

Branch: `feature/world-map`

## Problems fixed

1. **Map off-center** — `fitView()` centered on the *first level entry*, not
   the map, so the parchment drifted depending on where level 1-1 sat.
2. **Level names/details invisible** — root cause: `drawMap()` added the
   background `Graphics` to `mapRoot` *after* the landmark containers, so the
   opaque parchment rect painted over every pin, name, and star. Landmarks
   only appeared visible where the avatar/text happened to sit above.
3. **Flat look** — the map was a plain parchment rectangle with zone bands.

## What shipped

- **Island map**: deep-blue sea with wave dots; each world is now an
  organic island (wobbled-ellipse sand rim + grass top + coastline stroke),
  with deterministic trees/rocks kept clear of pins. Multiple worlds become
  an archipelago automatically — the dotted journey path sails between
  islands.
- **Location pins**: each level is a classic map pin — round head containing
  the level id (`1-1`), tapered point on the ground, name label and ★ rating
  underneath. Locked pins desaturate and keep their fog.
- **Centered fit**: `fitView()` now centers the whole sea rect inside the
  area above the journal bar, so the island sits in the middle of the screen.
- **Z-order fix**: background `Graphics` is added to `mapRoot` before
  landmarks and overlay texts; a staged `overlayTexts` array keeps banners
  above the sea but below pins.
- Removed a duplicated `drawAvatar()` call that spawned two "YOU" sprites.

Unchanged: drag-pan, wheel-zoom, click → level card, keyboard flow
(arrows/ENTER/digits/U/ESC), fog on fully-locked worlds.

## Verification

- `npm run check` — identity, secret scan, level validation, typecheck,
  25 unit tests, build: all pass.
- Playwright probe of the running game: `mapRoot` scale 0.80 centered at
  (62, 10); 4 landmark containers each containing pin Graphics + id + name +
  stars; locked levels 1-2…1-4 carry fog; exactly one "YOU" avatar; zero
  page errors.
