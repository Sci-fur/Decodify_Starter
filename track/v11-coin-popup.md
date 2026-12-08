# Track v11 — Coin score popups (feat/coin-popup)

## What shipped

- `GameScene.spawnScorePopup(x, y, text)` — a gold `+10` text that pops
  from 0.4→1.15 scale, drifts up 44 px, and fades out over 800 ms, then
  destroys itself. Fires on every coin collect alongside the existing
  particle burst + coin sfx.
- Reusable for future pickups (enemies, machines) — just call it with a
  different label/position.

## Verification

`npm run typecheck` + `npm run build` pass.
