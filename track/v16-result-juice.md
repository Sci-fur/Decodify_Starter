# Track v16 — Result screen juice (feat/result-juice)

## What shipped

- `buildBackdrop(complete)` — animated backdrop behind the result UI:
  two large soft glow orbs on slow sine paths, a continuous ember
  particle emitter rising from the bottom, and a bottom shade for
  depth. Tinted mint/amber for complete, ember-orange for game over.
- GAME OVER drama — longer title bounce (700 ms Back ease) + camera
  shake on appear.
- `pulseButton(y)` — extracted the Next halo; "Try again" gets the same
  pulsing glow.
- `transition(action)` — every exit (Next/Retry/Level select/Try again
  buttons and ENTER/ESC/R keys) now plays a click sfx, fades a veil to
  black over 220 ms while the camera zooms to 1.08, then runs the scene
  change. `leaving` flag prevents double-fires.

## Verification

`typecheck` + `build` pass.
