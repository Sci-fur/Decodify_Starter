# Known Issues / Fix Candidates

Audit date: 2026-12-08. Scope: `src/` (39 TS files). Baseline: `npm run typecheck`,
`npm test`, `npm run validate`, and `npm run check` (build + submission checks)
all pass — these are runtime/UX issues, not compile or test failures.

## Issues to fix

### 1. NPC dialogue auto-advances with no player input — MEDIUM — WONTFIX (by design)

> Re-reviewed: the docs describe bump-to-advance as the intended interaction
> ("each bump advances the dialogue", docs/CHALLENGES.md challenge 1), so this
> is a design choice, not a bug. Revisit only if playtesting feels rushed.

`src/scenes/GameScene.ts:169-171` calls `Npc.talk()` on every physics overlap
frame. `Npc.talk()` (`src/entities/Npc.ts:69-76`) advances `lineIndex` every
`nextTalkAt` interval (1200 ms) while the player merely stands near the NPC.

Result: walking into an NPC's overlap box cycles through **all** dialogue lines
automatically, one every ~1.2 s, and each bubble hides after 3.6 s — faster than
a player can read a line. There is no "press E to talk" gate.

Suggested fix: only advance on an explicit input (e.g. interact key), or require
a fresh overlap edge (player enters the zone) before starting the cycle, and/or
lengthen `nextTalkAt` / the bubble lifetime.

### 2. Phantom jump after window blur — LOW — FIXED (v1)

`src/systems/InputManager.ts:44-47`: `onBlur` clears `held` and `touch` but not
`jumpQueued`. A jump pressed in the same instant the window loses focus stays
queued and fires the moment the player returns.

Suggested fix: add `this.jumpQueued = false;` in `onBlur`.

### 3. Keyboard auto-repeat retriggers scene actions — LOW — FIXED (v3)

Scene handlers like `keydown-ENTER`, `keydown-SPACE`, `keydown-R`, and the
`Digit1-9` quick-play handler (`src/scenes/LevelSelectScene.ts:88-96`,
`src/scenes/ResultScene.ts:112-117`, `src/scenes/GameScene.ts:180-190`,
`src/scenes/PauseScene.ts:52-55`, `src/scenes/BootScene.ts:150-153`) do not
check `event.repeat`. Holding a key down re-fires `scene.start` /
`scene.restart` repeatedly. Mostly harmless (Phaser tolerates it) but can cause
flicker or double transitions.

Suggested fix: ignore events where `event.repeat === true` in the handlers that
trigger scene transitions.

### 4. `ResultScene.create` crashes without payload — LOW — FIXED (v3)

`src/scenes/ResultScene.ts:18-20` reads `data.outcome` unconditionally. The
scene is only ever started internally with a `RunResult`, but starting it from
the dev console (`game.scene.start('Result')`) throws a TypeError.

Suggested fix: default `data` (`create(data: RunResult = fallback)`) or guard
and redirect to `LEVEL_SELECT`.

### 5. `SaveManager.migrate` trusts `best` entry shapes — LOW — FIXED (v3)

`src/systems/SaveManager.ts:71` accepts `raw.best` as-is if it's an object.
A hand-edited or corrupted save like `{"1-1": "oops"}` passes validation;
`bestFor()` then returns a non-`BestEntry`, producing `undefined coins` text in
`LevelSelectScene`/`ResultScene`. `recordBest` itself survives it
(`previous?.coins ?? 0`).

Suggested fix: validate each `best` value has numeric `coins`/`score`, drop or
repair invalid entries during `migrate()`.

### 6. HUD lives display hardcodes max 3 — LOW — FIXED (v3)

`src/scenes/HudScene.ts:118-119` renders `'♡'.repeat(3 - lives)`. If starting
lives ever becomes configurable, the empty-heart count goes negative-wrong
(clamped by `Math.max`, so it just shows too few empty hearts).

Suggested fix: derive the max from a constant shared with `GameState`.

## Checked and rejected (not bugs)

- **Infinite tweens (`repeat: -1`) in `Coin`, `Goal`, `MovingPlatform`,
  `TitleScene`, `Npc`** — Phaser's `TweenManager` destroys all scene tweens on
  shutdown, so nothing leaks past a scene transition. `Coin.collect()` already
  calls `killTweensOf` before its pop tween (`src/entities/Coin.ts:46`).
- **`Npc` bubble tweens/`delayedCall`** — owned by the scene clock/tween
  manager; destroyed on shutdown. `showBubble` also destroys the previous
  bubble before creating a new one.
- **Pause/resume input double-handling** — a paused scene's input plugin does
  not process events, so `GameScene`'s key handlers can't fire while
  `PauseScene` is up; `HudScene.pauseGame` additionally guards with
  `isPaused(SCENES.GAME)`.
- **`finishRun`/`gameOver`/`completeLevel` re-entry** — all guarded by the
  `finished`/`dying` flags.
- **`carryRiders` platform motion** — the `platformPrev` map is pruned each
  frame and `dx/dy` are computed correctly (documented workaround for Arcade
  resetting body deltas).
