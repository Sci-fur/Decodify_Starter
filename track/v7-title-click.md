# Track v7 — Title screen mouse input fix

Branch: `fix/title-clickable`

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

## Fix

- `drawSunGear()` now draws centered on `(0, 0)` instead of absolute coords.
- The gear is wrapped in a `Container` at `(884, 44)` with `setSize(44, 44)` +
  `setInteractive({ useHandCursor: true })`, giving it a real rectangle hit
  area (same pattern as `Button`).
- Hover scale now grows around the gear's own center instead of shifting the
  drawing (previously `setScale` on a 0,0-anchored Graphics moved it).

File: `src/scenes/BootScene.ts` (TitleScene gear + drawSunGear only).

## Verification

Playwright against `npm run dev` (1280×720):

- Click "Play" → LevelSelect opens
- Click "Help" → panel opens; click dim → closes
- Click gear → Settings overlay opens
- Click Journey card → LevelSelect opens
- Zero page errors

`npm run typecheck` and `npm test` (25 tests) pass.
