# Track v15 — Hero customization (feat/character-select)

## What shipped

- `Settings.hero` — persisted hero variant index; `HERO_NAMES`/
  `HERO_TINTS` exported (Explorer white, Ruby orange, Violet purple,
  Mint green).
- `Player` applies the tint on spawn and restores it after the hurt
  flash (previously `clearTint()` wiped it).
- Settings overlay gained a **Hero** row cycling the four variants —
  panel height bumped to fit.

## Verification

`typecheck` + `build` pass.
