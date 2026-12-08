import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { applyAudioSettings } from '@/core/audio';
import { HERO_NAMES, settings } from '@/systems/Settings';

/**
 * Modal settings panel: Music / SFX toggles, persisted via Settings.
 * Open it from the title screen's sun-gear (or anywhere with
 * `new SettingsOverlay(scene, onClose)`).
 */
export class SettingsOverlay extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, onClose?: () => void) {
    super(scene, GAME.WIDTH / 2, GAME.HEIGHT / 2);

    const w = 380;
    const h = 400;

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

    const music = this.makeToggle(scene, -w / 2 + 40, -40, 'Music', () => settings.music);
    const sfx = this.makeToggle(scene, -w / 2 + 40, 30, 'Sound FX', () => settings.sfx);

    const envName = scene.add
      .text(-w / 2 + 40, 100, 'Environment', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#eaf3ff',
      });
    // Align with the toggle boxes above: names at left, boxes in one column.
    const envBox = scene.add
      .rectangle(-w / 2 + 230, 100, 96, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    const envLabel = scene.add
      .text(-w / 2 + 230, 100, settings.environment.toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffd166',
      })
      .setOrigin(0.5);
    envBox.on('pointerdown', () => {
      settings.cycleEnvironment();
      envLabel.setText(settings.environment.toUpperCase());
    });

    const heroName = scene.add
      .text(-w / 2 + 40, 148, 'Hero', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#eaf3ff',
      });
    const heroBox = scene.add
      .rectangle(w / 2 - 30, 148, 110, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    const heroLabel = scene.add
      .text(w / 2 - 30, 148, HERO_NAMES[settings.hero] ?? 'Explorer', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);
    heroBox.on('pointerdown', () => {
      settings.cycleHero();
      heroLabel.setText(HERO_NAMES[settings.hero] ?? 'Explorer');
    });

    music.box.on('pointerdown', () => {
      settings.toggleMusic();
      applyAudioSettings();
      music.refresh();
    });
    sfx.box.on('pointerdown', () => {
      settings.toggleSfx();
      sfx.refresh();
    });

    const closeBtn = scene.add
      .text(0, h / 2 - 34, 'Close  (ESC)', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => this.close(onClose));

    this.add([dim, panel, title, ...music.parts, ...sfx.parts, envName, envBox, envLabel, heroName, heroBox, heroLabel, closeBtn]);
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
      .rectangle(x + 190, y, 96, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });

    const label = scene.add
      .text(x + 190, y, '', {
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

  private close(onClose?: () => void): void {
    this.destroy();
    onClose?.();
  }
}
