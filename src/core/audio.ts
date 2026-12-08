import Phaser from 'phaser';
import { settings } from '@/systems/Settings';

/**
 * Thin wrapper over Phaser's sound manager.
 *
 * Two rules, same as the AI client:
 *   1. never assume a file exists — `cache.audio.exists` guards every play;
 *   2. never block the game loop — everything here is fire-and-forget.
 *
 * The `settings.music` / `settings.sfx` toggles (Settings overlay) gate
 * playback; `applyAudioSettings()` live-updates the music volume.
 */

const MUSIC_KEY = 'music';
const MUSIC_VOLUME = 0.16;

let music: (Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound) | null = null;
let unlockBound = false;

/** Play a one-shot SFX if the file loaded and SFX are enabled. */
export function playSfx(
  scene: Phaser.Scene,
  key: string,
  config: Phaser.Types.Sound.SoundConfig = {},
): void {
  if (!settings.sfx) return;
  if (!scene.cache.audio.exists(key)) return;
  scene.sound.play(key, { volume: 0.6, ...config });
}

/**
 * Start the looping music track. Safe to call every time a level scene is
 * created: it no-ops once playing, and retries after the browser's
 * first-gesture audio unlock.
 */
export function startMusic(scene: Phaser.Scene): void {
  if (!scene.cache.audio.exists(MUSIC_KEY)) return;

  if (!music) {
    music = scene.sound.add(MUSIC_KEY, { loop: true, volume: 0 }) as
      | Phaser.Sound.WebAudioSound
      | Phaser.Sound.HTML5AudioSound;
  }
  applyAudioSettings();

  const manager = scene.sound as Phaser.Sound.WebAudioSoundManager;
  if (manager.context && manager.context.state !== 'running') {
    if (!unlockBound) {
      unlockBound = true;
      manager.once('unlocked', () => {
        if (settings.music && music && !music.isPlaying) music.play();
      });
      manager.unlock();
    }
    return;
  }

  if (settings.music && !music.isPlaying) music.play();
}

/** Push the current music/sfx toggles into live audio state. */
export function applyAudioSettings(): void {
  if (music) music.setVolume(settings.music ? MUSIC_VOLUME : 0);
}
