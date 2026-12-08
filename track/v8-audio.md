# Track v8 — Audio: SFX + music (Challenge 11)

Branch: `feature/audio` (stacked on `fix/title-clickable`)

> **Merge note:** rebased onto teammate's `main` updates. Their
> `noAudio: true` flag in `src/main.ts` (added "until sound assets land")
> is removed here — this branch *is* the sound assets landing. Their
> parallel title-screen hit-area fix (`ba7079a`) and dialogue-restart fix
> (`6d784e3`) merged cleanly with the audio call sites.

## What shipped

Full sound for the game — previously silent by design. All audio is
**synthesized in code** (`scripts/generate-audio.ts`, `npm run audio`), so
there are no samples and no licenses to track.

### Generated files (`public/audio/`, ~330 KB total)

| Key | When |
| --- | --- |
| `jump` | player jumps |
| `coin` | coin collected (random `detune` ±80 cents) |
| `stomp` | enemy stomped |
| `spring` | spring launch |
| `hurt` / `death` | taking a hit / dying |
| `win` | level complete |
| `click` | menu button press |
| `talk` | NPC dialogue advance |
| `music` | 9.6 s chiptune loop (I–V–vi–IV, 100 BPM) |

### Code

- `src/core/audio.ts` — `playSfx`, `startMusic`, `applyAudioSettings`.
  Every play is guarded by `cache.audio.exists`: deleting `public/audio/`
  leaves the game fully playable, just silent.
- `PreloadScene.preload()` loads all 10 keys.
- Call sites: `Player` (jump/spring/hurt/death), `GameScene` (coin, stomp,
  win, dialogue blip), `Button` (click).
- Music starts on the first keyboard/pointer gesture inside `GameScene`
  (browser autoplay rule), loops across scenes, and live-follows the
  settings toggles.
- The existing **Music** / **Sound FX** toggles in `SettingsOverlay` now
  actually work — `applyAudioSettings()` updates the live music volume.

## Verification

- `cache.audio.exists` true for all 10 keys in the running game.
- Music reaches `isPlaying: true` at volume 0.32 after first input;
  AudioContext unlock verified (`state: running`).
- Bug found & fixed during verification: SFX WAVs were written with a
  0 Hz header (wrong arg to `toWav`) — regenerated correctly.
- `npm run check` — identity, secret scan, level validation, typecheck,
  25 unit tests, build: **all pass**.

## Notes for teammates

- Re-run `npm run audio` after editing synth functions; output is
  deterministic.
- To add a sound: synth entry → `npm run audio` → preload row →
  `playSfx(scene, 'key')`. Recipe in `public/audio/README.md`.
