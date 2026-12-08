# Audio

All sound is **generated, not sampled** — `scripts/generate-audio.ts`
(`npm run audio`) synthesizes every file below, so there are no licenses or
attribution to track. Re-run the script any time; output is deterministic.

| Key     | File        | When                          |
| ------- | ----------- | ----------------------------- |
| `jump`  | `jump.wav`  | player jumps                  |
| `coin`  | `coin.wav`  | coin collected (random pitch) |
| `stomp` | `stomp.wav` | enemy stomped                 |
| `spring`| `spring.wav`| spring launch                 |
| `hurt`  | `hurt.wav`  | player takes a hit            |
| `death` | `death.wav` | player dies                   |
| `win`   | `win.wav`   | level complete                |
| `click` | `click.wav` | menu button press             |
| `talk`  | `talk.wav`  | NPC dialogue advance          |
| `music` | `music.wav` | looping level theme            |

Playback lives in `src/core/audio.ts` and is gated by the **Music** / **Sound
FX** toggles in the settings overlay (sun-gear on the title screen). Every
play is guarded by `cache.audio.exists`, so deleting this folder leaves the
game fully playable — just silent.

To add a sound: add a synth entry in `scripts/generate-audio.ts`, run
`npm run audio`, add a `[key, 'audio/file.wav']` row in
`PreloadScene.preload()` (`src/scenes/BootScene.ts`), then call
`playSfx(scene, 'key')` where it happens.
