# Track v7 — Title screen mouse input fix

Branch: `fix/title-clickable`

> **Merge note:** this fix was developed in parallel on both machines. The
> version that landed on `main` (`ba7079a`) uses an invisible `Zone` for the
> gear hit area plus explicit `Rectangle` hit areas on `Button`/Journey card.
> This branch originally wrapped the gear in a sized `Container`; on rebase
> it was dropped in favour of main's implementation. The report is kept for
> the track history — the bug and verification below apply to both.

## Problem

Every mouse click on the title screen threw
`TypeError: input.hitAreaCallback is not a function` inside Phaser's
`InputManager.pointWithinHitArea`. The exception aborted the whole hit test,
so **no** pointer input worked on the landing page — menu buttons, the
Journey card, and the settings gear were all dead to the mouse. Keyboard
navigation still worked, which masked the bug.

## Root cause

The sun-gear settings button was a `Phaser.GameObjects.Graphics` with
`setInteractive({ useHandCursor: true })`. Graphics objects have no texture
size, so Phaser's `setHitAreaFromTexture` fallback skipped it (width/height =
0) yet still created an `InteractiveObject` with `hitArea: null` and
`hitAreaCallback: null` — a poisoned entry in the scene's input list that
crashed hit testing on every pointer event.

## Fix (as merged on main)

- The gear stays a `Graphics` drawn at `(884, 44)`; an invisible
  `this.add.zone(884, 44, 52, 52)` carries the interactivity and hover
  handlers.
- `Button` and the Journey card pass an explicit `Rectangle` hit area +
  `Rectangle.Contains` callback instead of relying on inferred bounds.

Files: `src/scenes/BootScene.ts`, `src/ui/Button.ts`.

## Verification

Playwright against `npm run dev` (1280×720):

- Click "Play" → LevelSelect opens
- Click "Help" → panel opens; click dim → closes
- Click gear → Settings overlay opens
- Click Journey card → LevelSelect opens
- Zero page errors

`npm run typecheck` and `npm test` (25 tests) pass.
