# Track v12 — World map: one island per level + chrome

Branch: `fix/title-panel-close` (iteration on the v9/v11 island map)

## Concept

The map is now a proper sea chart where **every level is its own island**,
scattered across two serpentine lanes in journey order, with a dotted
sailing route connecting them.

## What changed

- **Per-level islands**: `buildEntries()` flattens all worlds into journey
  order and scatters one island per level (`SEA_W × MAP_H` sea sheet,
  lanes at y=300/435, staggered x with jitter).
- **Theme-shaped islands** (`ISLAND_STYLES` + `drawIsland()`): each island's
  silhouette, wobble and grass colour come from the level's `theme`:
  - `meadow` → wide gentle hill + tiny cabin (home concept)
  - `dusk` → mid island + campfire
  - `cave` → tall rocky crag island + purple peaks
  - `night` → dark island + crescent moon
  Sand rim, coastline stroke, trees/rocks decor on every island; locked
  levels get a fog blanket over the whole island.
- **Compass moved above the map**: the rose is now screen-space chrome in
  the top-right corner (fixed, doesn't pan/zoom with the map).
- **HOME button**: clickable `⌂ HOME` under the WORLD MAP title returns to
  the landing scene (ESC still works too).
- World name banner(s) sit in the top margin of the sea sheet.

## Verification

- `npm run check` — all gates pass.
- Playwright probe: 4 islands placed (1-1 meadow, 1-2 dusk, 1-3 cave,
  1-4 night), scale 0.72 centred; clicking HOME returns to `Title`; zero
  page errors.
