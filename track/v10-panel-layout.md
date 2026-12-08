# Track v10 — Title panel layout fix

Branch: `fix/title-panel-close`

## Problem

On the title screen, the **Close (ESC / click)** label in the Help, Credits,
and Settings panels overlapped the panel content:

- `showPanel()` sized the panel as `60 + lines * 30` but the body text
  (16 px + 8 spacing ≈ 24 px/line) plus title needed more room, so the close
  label landed on top of the last body line.
- `SettingsOverlay` used a fixed `h = 300`; the Environment row (y = 100,
  30 px tall) reached y = 115 while Close sat at y = 116.

## Fix

- `src/scenes/BootScene.ts` → `showPanel()`: panel height is now
  `108 + lines * 26`, title at `-h/2 + 32`, body at `-h/2 + 68`, close stays
  at `h/2 - 26` — ~14 px clear gap below the body for any line count.
- `src/ui/SettingsOverlay.ts`: panel height `300 → 336`, so Close (y = 134)
  clears the Environment row (bottom y = 115) with ~14 px gap.
- `src/ui/SettingsOverlay.ts`: Environment box/label moved from the far
  right (`w/2 - 30`) into the same column as the Music/SFX toggle boxes
  (`-w/2 + 230` = x 40), so all setting controls share one alignment.
- `src/ui/SettingsOverlay.ts`: all three setting boxes (Music, Sound FX,
  Environment) standardized to 96×30.

## Verification

Playwright measured text bounds on the live game (1280×720):

- Help: body bottom y = 71, close top y = 85 — no overlap
- Credits: body bottom y = 58, close top y = 72 — no overlap
- Settings: env row bottom y = 115, close top y ≈ 124 — no overlap

`npm run typecheck` passes.
