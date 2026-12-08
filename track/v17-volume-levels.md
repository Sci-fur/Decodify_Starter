# Track v17 — Volume levels (LOW / MEDIUM / HIGH)

Branch: `feature/volume-settings`

## What shipped

- `Settings` gains `musicVolume` / `sfxVolume` (`'low' | 'medium' | 'high'`,
  default `medium`), persisted in `decodify.settings.v1` with safe
  migration for older saves, plus `cycleVolume()`.
- `src/core/audio.ts` applies the levels live:
  - Music: base 0.16 × { low 0.55, med 1.0, high 1.7 }
  - SFX: requested volume × { low 0.5, med 1.0, high 1.6 }, clamped ≤ 1
- `SettingsOverlay` rebuilt as a uniform row list (h=510): Music ON/OFF,
  **Music Vol**, Sound FX ON/OFF, **SFX Vol**, Environment, Hero — the
  env/hero rows now share a generic `makeCycle` row builder, and toggles
  play a click sample when flipped.
- Level select (`LevelSelectScene`) gets a ⚙ button top-right that opens
  the same overlay, so volume can be changed without leaving the map.
  (The title screen's sun-gear opens the same overlay as before.)

## Verification

- `npm run typecheck` clean; volume fields round-trip through
  `localStorage` with defaults for pre-existing saves.
