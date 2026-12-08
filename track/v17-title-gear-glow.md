# Track v17 — Sun-gear radiation + neon map border (feat/title-gear-glow)

## Sun-gear

- Split into three visual layers inside one static interactive container:
  pulsing glow circle, rotating teeth Graphics, gently pulsing core.
- Teeth orbit continuously (9 s/rev); hover kills and re-spins at 2.2 s/rev,
  unhover restores. Glow alpha/scale breathes; hover pushes it brighter.
- Click fires a 14-particle gold burst + expanding flash ring, then opens
  Settings. Hit area is an explicit Rectangle on the container — visuals
  animate inside it, input zone never moves.

## Journey card

- Cyan neon rounded-rect border drawn as the card's first child (behind
  frame/map/text), alpha breathing 0.35↔0.95 every 1.4 s.
- Card hover freezes the pulse at full alpha + slight scale-up; pointer-out
  resumes the breathing tween.

## Verification

`typecheck` + `build` pass. Scene-owned tweens die with the scene — no
leak; `gearSpin` tween is replaced (stop+new) rather than stacked.
