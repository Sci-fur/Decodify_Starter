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

    // Grid layout: labels at x=-150, toggle boxes all in one column at x=40,
    // rows evenly spaced every 60 px.
    const LABEL_X = -w / 2 + 40;
    const BOX_X = -w / 2 + 230;
    const BOX_W = 96;
    const ROWS = [-90, -30, 30, 90];

    const music = this.makeToggle(scene, LABEL_X, BOX_X, ROWS[0], 'Music', () => settings.music);
    const sfx = this.makeToggle(scene, LABEL_X, BOX_X, ROWS[1], 'Sound FX', () => settings.sfx);

    const envName = scene.add
      .text(LABEL_X, ROWS[2], 'Environment', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#eaf3ff',
      });
    const envBox = scene.add
      .rectangle(BOX_X, ROWS[2], BOX_W, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    const envLabel = scene.add
      .text(BOX_X, ROWS[2], settings.environment.toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffd166',
      })
      .setOrigin(0.5);
    envBox.on('pointerdown', () => {
      settings.cycleEnvironment();
      envLabel.setText(settings.environment.toUpperCase());
    });
    this.addPressFeedback(envBox);

    const heroName = scene.add
      .text(LABEL_X, ROWS[3], 'Hero', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#eaf3ff',
      });
    const heroBox = scene.add
      .rectangle(BOX_X, ROWS[3], BOX_W, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    const heroLabel = scene.add
      .text(BOX_X, ROWS[3], HERO_NAMES[settings.hero] ?? 'Explorer', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);
    heroBox.on('pointerdown', () => {
      settings.cycleHero();
      heroLabel.setText(HERO_NAMES[settings.hero] ?? 'Explorer');
    });
    this.addPressFeedback(heroBox);

    music.box.on('pointerdown', () => {
      settings.toggleMusic();
      applyAudioSettings();
      music.refresh();
    });
    sfx.box.on('pointerdown', () => {
      settings.toggleSfx();
      sfx.refresh();
    });

    // Close as a proper bottom button, clear of the last row (y=90 + 15 = 105).
    const closeY = h / 2 - 40;
    const closeBox = scene.add
      .rectangle(0, closeY, 120, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    const closeBtn = scene.add
      .text(0, closeY, 'Close  (ESC)', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);
    closeBox.on('pointerdown', () => this.close(onClose));
    this.addPressFeedback(closeBox);

    this.add([dim, panel, title, ...music.parts, ...sfx.parts, envName, envBox, envLabel, heroName, heroBox, heroLabel, closeBox, closeBtn]);
    this.setDepth(DEPTH.overlay + 10);
    scene.add.existing(this);

    scene.input.keyboard?.once('keydown-ESC', () => this.close(onClose));
  }

  private makeToggle(
    scene: Phaser.Scene,
    labelX: number,
    boxX: number,
    y: number,
    name: string,
    read: () => boolean,
  ): {
    parts: Phaser.GameObjects.GameObject[];
    box: Phaser.GameObjects.Rectangle;
    refresh: () => void;
  } {
    const nameText = scene.add.text(labelX, y, name, {
      fontFamily: GAME.FONT,
      fontSize: '19px',
      color: '#eaf3ff',
    });

    const box = scene.add
      .rectangle(boxX, y, 96, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    this.addPressFeedback(box);

    const label = scene.add
      .text(boxX, y, '', {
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

  /** Hover glow + click squash on any interactive box. */
  private addPressFeedback(box: Phaser.GameObjects.Rectangle): void {
    const scene = box.scene;
    box.on('pointerover', () => {
      box.setFillStyle(0x2e3d55);
      scene.tweens.killTweensOf(box);
      scene.tweens.add({ targets: box, scale: 1.05, duration: 120, ease: 'Sine.easeOut' });
    });
    box.on('pointerout', () => {
      box.setFillStyle(0x22304a);
      scene.tweens.killTweensOf(box);
      scene.tweens.add({ targets: box, scale: 1, duration: 120, ease: 'Sine.easeOut' });
    });
    box.on('pointerdown', () => {
      scene.tweens.killTweensOf(box);
      scene.tweens.add({ targets: box, scale: 0.92, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
    });
  }

  private close(onClose?: () => void): void {
    this.destroy();
    onClose?.();
  }
}
