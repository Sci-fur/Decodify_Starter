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
    const h = 380;
    const nameX = -w / 2 + 30;
    // All value boxes share one column so every row lines up.
    const toggleX = -13;
    const valueX = 93;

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
    const rowGap = 60;

    // --- rows -------------------------------------------------------------
    parts.push(...this.makeAudioRow(scene, nameX, toggleX, valueX, y, 'Music', 'music'));
    y += rowGap;
    parts.push(...this.makeAudioRow(scene, nameX, toggleX, valueX, y, 'Sound FX', 'sfx'));
    y += rowGap;
    parts.push(
      ...this.makeCycleRow(scene, nameX, valueX, y, 'Environment', () => settings.environment.toUpperCase(), () => {
        settings.cycleEnvironment();
      }),
    );
    y += rowGap;
    parts.push(
      ...this.makeCycleRow(scene, nameX, valueX, y, 'Hero', () => HERO_NAMES[settings.hero] ?? 'Explorer', () => {
        settings.cycleHero();
      }),
    );

    const closeBtn = scene.add
      .text(0, h / 2 - 30, 'Close  (ESC)', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#eaf3ff'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#9fb4cc'));
    closeBtn.on('pointerdown', () => this.close(onClose));
    parts.push(closeBtn);

    this.add(parts);
    this.setDepth(DEPTH.overlay + 10);
    scene.add.existing(this);

    scene.input.keyboard?.once('keydown-ESC', () => this.close(onClose));
  }

  /** Small box + centred label, same footprint for every row. */
  private makeBox(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    fontSize: string,
  ): { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text } {
    const box = scene.add
      .rectangle(x, y, width, 30, 0x22304a)
      .setStrokeStyle(2, 0x9fb4cc, 0.5)
      .setInteractive({ useHandCursor: true });
    this.addPressFeedback(box);
    const label = scene.add
      .text(x, y, '', {
        fontFamily: GAME.MONO,
        fontSize,
        color: '#ffd166',
      })
      .setOrigin(0.5);
    return { box, label };
  }

  private makeNameText(scene: Phaser.Scene, x: number, y: number, name: string): Phaser.GameObjects.Text {
    return scene.add.text(x, y, name, {
      fontFamily: GAME.FONT,
      fontSize: '19px',
      color: '#eaf3ff',
    });
  }

  /**
   * One audio row: name, ON/OFF toggle, and a LOW/MED/HIGH volume cycler.
   * `kind` picks which settings pair it drives ('music' | 'sfx').
   */
  private makeAudioRow(
    scene: Phaser.Scene,
    nameX: number,
    toggleX: number,
    valueX: number,
    y: number,
    name: string,
    kind: 'music' | 'sfx',
  ): Phaser.GameObjects.GameObject[] {
    const enabled = kind === 'music' ? () => settings.music : () => settings.sfx;
    const volume = kind === 'music' ? () => settings.musicVolume : () => settings.sfxVolume;
    const parts: Phaser.GameObjects.GameObject[] = [this.makeNameText(scene, nameX, y, name)];

    const toggle = this.makeBox(scene, toggleX, y, 96, '14px');
    const refreshToggle = () => {
      const on = enabled();
      toggle.label.setText(on ? 'ON' : 'OFF').setColor(on ? '#7ef2d0' : '#c98a8a');
    };
    refreshToggle();
    toggle.box.on('pointerdown', () => {
      if (kind === 'music') settings.toggleMusic();
      else settings.toggleSfx();
      applyAudioSettings();
      refreshToggle();
      playSfx(scene, 'click', { volume: 0.4 });
    });
    parts.push(toggle.box, toggle.label);

    const vol = this.makeBox(scene, valueX, y, 100, '13px');
    const refreshVol = () => vol.label.setText(volume().toUpperCase());
    refreshVol();
    vol.box.on('pointerdown', () => {
      settings.cycleVolume(kind === 'music' ? 'musicVolume' : 'sfxVolume');
      applyAudioSettings();
      refreshVol();
      playSfx(scene, kind === 'music' ? 'click' : 'coin', { volume: 0.4 });
    });
    parts.push(vol.box, vol.label);

    return parts;
  }

  /** One click-to-cycle row (environment, hero, …) with a right-side value box. */
  private makeCycleRow(
    scene: Phaser.Scene,
    nameX: number,
    valueX: number,
    y: number,
    name: string,
    read: () => string,
    onPick: () => void,
  ): Phaser.GameObjects.GameObject[] {
    const box = this.makeBox(scene, valueX, y, 100, '13px');
    const refresh = () => box.label.setText(read());
    refresh();
    box.box.on('pointerdown', () => {
      onPick();
      refresh();
    });
    return [this.makeNameText(scene, nameX, y, name), box.box, box.label];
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
