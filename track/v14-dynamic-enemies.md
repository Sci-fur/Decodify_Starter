# Track v14 — Dynamic enemy scaling (feat/dynamic-enemies)

## What shipped

- `content/index.ts`: `difficulty()` computes a ramp from the level's flat
  index across all worlds (`1 + idx * 0.12`); `scaleEnemy()` applies it to
  every spawned enemy — `speed` and `points` scale up, and at diff ≥ 1.3
  the enemy is tinted red as an "elite".
- Applied to `enemy.walker` and `enemy.wisp` factories; any future enemy
  registered through `scaleEnemy()` gets the same ramp for free.

## Verification

`typecheck` + `build` pass.
