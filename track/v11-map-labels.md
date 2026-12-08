# Track v11 — World map: sea-chart polish + readable labels

Branch: `fix/title-panel-close` (iteration on the v9 island map)

## What changed

- **One-piece sea chart**: continuous sea with a lighter northern band,
  wave glints, and a dark vignette border so the whole thing reads as a
  single map sheet. Compass rose (with `N`) in the top-right corner.
- **Island detail**: mountain peaks with snowcaps along the top rim and a
  lake with a shoreline glint low on the island, in addition to the sand
  rim, grass, coastline stroke, trees and rocks from v9.
- **Readable level labels**: the pin head no longer crams the level id at
  10 px. Each level now gets a parchment name tag under the pin showing
  `1-1 · First Steps` (id + name, 14 px bold on cream), with the ★ row
  tucked beneath. Locked tags desaturate and the fog ellipse now covers
  the whole tag.
- Click radius for pins/tags widened 60 → 75 map units.

## Verification

- `npm run typecheck` clean; scene-graph probe shows all four landmarks
  rendering `Graphics + "1-x · name" + stars`; zero page errors.
