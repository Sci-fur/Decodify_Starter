# Track v12 — Super-power machines (feat/power-pickups)

## What shipped

- `src/entities/PowerMachine.ts` — new `machine` entity, two kinds:
  - **cannon**: pulses with a red aura, every ~2.4 s telegraphs then blasts
    the nearest enemy in 460 px — kills it, +50 score, particle burst,
    "+50" popup.
  - **jet**: touch for a 5 s jetpack (`player.jetUntil`) — hold jump to
    climb, fall speed capped for floaty flight; "JETPACK!" popup + sfx.
- `Player.jetUntil` + flight logic in `update` (uses `input.jumpHeld`).
- `GameScene.burstPublic` / `scorePopup` — public helpers so entities
  outside the scene can spawn particles and floating score text.
- Registered `machine` in `content/index.ts`; `kind` comes from level JSON.
- Placed: `1-3` jet (helps the high route), `1-4` cannon (wisp alley) + jet.

## Verification

`validate` (4 levels), `typecheck`, `build` all pass.
