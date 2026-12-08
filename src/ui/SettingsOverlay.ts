import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { applyAudioSettings, playSfx } from '@/core/audio';
import { HERO_NAMES, settings } from '@/systems/Settings';

/**
 * Modal settings panel: Music / SFX toggles + volume levels,
 * environment and hero pickers — all persisted via Settings.
 * Open it from the title screen's sun-gear or the map's ⚙ button
 * (or anywhere with `new SettingsOverlay(scene, onClose)`).
 */
export class SettingsOverlay extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, onClose?: () => void) {
    super(scene, GAME.WIDTH / 2, GAME.HEIGHT / 2);

    const w = 380;
    const h = 510;
    const left = -w / 2 + 40;

    const dim = scene.add
      .rectangle(-GAME.WIDTH / 2, -GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.66)
      .setOrigin(0)
      .setInteractive();
    dim.on('pointerdown', () => this.close(onClose));

    const panel = scene.add.rectangle(0, 0, w, h, 0x101a2b, 0.97).setStrokeStyle(2, 0xffd166, 0.5);
    const title = scene.add
      .text(0, -h / 2 + 26, 'SETTINGS', {
        fontFamily: GAME.FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const parts: Phaser.GameObjects.GameObject[] = [dim, panel, title];
    let y = -h / 2 + 92;
    const rowGap = 62;

    // --- audio rows -------------------------------------------------------
    const music = this.makeToggle(scene, left, y, 'Music', () => settings.music);
    music.box.on('pointerdown', () => {
      settings.toggleMusic();
      applyAudioSettings();
      music.refresh();
      playSfx(scene, 'click', { volume: 0.4 });
    });
    parts.push(...music.parts);
    y += rowGap;

    const musicVol = this.makeCycle(
      scene,
      left,
      y,
      'Music Vol',
      () => settings.musicVolume.toUpperCase(),
      () => {
        settings.cycleVolume('musicVolume');
        applyAudioSettings();
        musicVol.refresh();
        playSfx(scene, 'click', { volume: 0.4 });
      },
    );
    parts.push(...musicVol.parts);
    y += rowGap;

    const sfx = this.makeToggle(scene, left, y, 'Sound FX', () => settings.sfx);
    sfx.box.on('pointerdown', () => {
      settings.toggleSfx();
      sfx.refresh();
      playSfx(scene, 'click', { volume: 0.4 });
    });
    parts.push(...sfx.parts);
    y += rowGap;

    const sfxVol = this.makeCycle(
      scene,
      left,
      y,
      'SFX Vol',
      () => settings.sfxVolume.toUpperCase(),
      () => {
        settings.cycleVolume('sfxVolume');
        sfxVol.refresh();
        playSfx(scene, 'coin', { volume: 0.4 });
      },
    );
    parts.push(...sfxVol.parts);
    y += rowGap;

    // --- world rows -------------------------------------------------------
    const env = this.makeCycle(
      scene,
      left,
      y,
      'Environment',
      () => settings.environment.toUpperCase(),
      () => {
        settings.cycleEnvironment();
        env.refresh();
      },
    );
    parts.push(...env.parts);
    y += rowGap;

    const hero = this.makeCycle(
      scene,
      left,
      y,
      'Hero',
      () => HERO_NAMES[settings.hero] ?? 'Explorer',
      () => {
        settings.cycleHero();
        hero.refresh();
      },
    );
    parts.push(...hero.parts);

    const closeBtn = scene.add
      .text(0, h / 2 - 32, 'Close  (ESC)', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.close(onClose));
    parts.push(closeBtn);

    this.add(parts);
    this.setDepth(DEPTH.overlay + 10);
    scene.add.existing(this);

    scene.input.keyboard?.once('keydown-ESC', () => this.close(onClose));
  }

  private makeToggle(
    scene: Phaser.Scene,
    x: number,
    y: number,
    name: string,
    read: () => boolean,
  ): {
    parts: Phaser.GameObjects.GameObject[];
    box: Phaser.GameObjects.Rectangle;
    refresh: () => void;
  } {
    const nameText = scene.add.text(x, y, name, {
      fontFamily: GAME.FONT,
      fontSize: '19px',
      color: '#eaf3ff',
    });

    const box = scene.add
      .rectangle(x + 210, y, 96, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });

    const label = scene.add
      .text(x + 210, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
      })
      .setOrigin(0.5);

    const refresh = () => {
      const on = read();
      label.setText(on ? 'ON' : 'OFF').setColor(on ? '#7ef2d0' : '#c98a8a');
    };
    refresh();

    return { parts: [nameText, box, label], box, refresh };
  }

  /** A click-to-cycle row (volume levels, environment, hero, …). */
  private makeCycle(
    scene: Phaser.Scene,
    x: number,
    y: number,
    name: string,
    read: () => string,
    onPick: () => void,
  ): {
    parts: Phaser.GameObjects.GameObject[];
    box: Phaser.GameObjects.Rectangle;
    refresh: () => void;
  } {
    const nameText = scene.add.text(x, y, name, {
      fontFamily: GAME.FONT,
      fontSize: '19px',
      color: '#eaf3ff',
    });

    const box = scene.add
      .rectangle(x + 210, y, 110, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });

    const label = scene.add
      .text(x + 210, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const refresh = () => label.setText(read());
    refresh();

    box.on('pointerdown', onPick);

    return { parts: [nameText, box, label], box, refresh };
  }

  private close(onClose?: () => void): void {
    this.destroy();
    onClose?.();
  }
}
