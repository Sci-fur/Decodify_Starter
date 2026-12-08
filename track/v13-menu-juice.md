# Track v13 — Pause & result screen juice (feat/menu-juice)

## PauseScene

- Dim raised to 0.8; soft gold glow breathing behind the title.
- "PAUSED" drops in with a Back-ease spring scale.
- Buttons fade + slide up staggered (220/310/400 ms); all start fully
  opaque at the end so nothing stays grayed out.
- Pulsing green halo behind Resume; quiet filtered click sfx on open.
- Existing Button hover-glow/click-squash applies automatically.

## ResultScene

- "LEVEL COMPLETE"/"GAME OVER" spring drop-in; level name fades in.
- Win/hurt stinger via playSfx.
- Star rating: 1–3 gold ★ pop in staggered with a tilt; 3 stars fires a
  confetti burst (60 particles, 'particle' texture).
- Coins/Score/Lives count up from 0 over 900 ms via addCounter.
- Buttons stagger in; pulsing halo behind the primary (Next) button.

## Verification

`typecheck` + `build` pass.
