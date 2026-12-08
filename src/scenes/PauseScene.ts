import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { applyAudioSettings, playSfx } from '@/core/audio';
import { settings } from '@/systems/Settings';
import { Button } from '@/ui/Button';
import { input } from '@/systems/InputManager';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.8)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    playSfx(this, 'click', { volume: 0.5, detune: -300 });

    // Soft glow behind the title.
    const glow = this.add
      .circle(GAME.WIDTH / 2, 120, 130, 0xffd166, 0.08)
      .setDepth(DEPTH.overlay - 0.5);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.05, to: 0.16 },
      scale: { from: 0.9, to: 1.08 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const title = this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(0);
    this.tweens.add({
      targets: title,
      scale: 1,
      duration: 480,
      ease: 'Back.easeOut',
      delay: 60,
    });

    const resumeGlow = this.add
      .ellipse(GAME.WIDTH / 2, 232, 280, 60, 0x2f9e6b, 0.25)
      .setDepth(DEPTH.overlay - 0.5)
      .setAlpha(0);
    this.tweens.add({
      targets: resumeGlow,
      alpha: { from: 0, to: 0.35 },
      duration: 800,
      delay: 350,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const buttons: Button[] = [];
    const mk = (y: number, label: string, opts: { primary?: boolean; onClick: () => void }) => {
      const b = new Button(this, GAME.WIDTH / 2, y, label, opts);
      // Buttons must sit above the dim overlay or they render greyed out.
      b.setDepth(DEPTH.overlay);
      b.setAlpha(0).setY(y + 26);
      this.tweens.add({
        targets: b,
        alpha: 1,
        y,
        duration: 320,
        ease: 'Back.easeOut',
        delay: 220 + buttons.length * 90,
      });
      buttons.push(b);
      return b;
    };

    mk(228, 'Resume', { primary: true, onClick: () => this.resume() });
    mk(284, 'Restart level', { onClick: () => this.restart() });
    mk(340, 'Quit to level select', { onClick: () => this.quit() });
    mk(396, 'Home (title)', { onClick: () => this.goHome() });

    // Divider separating navigation from audio controls.
    this.add
      .rectangle(GAME.WIDTH / 2, 432, 280, 1, 0xd8b36a, 0.4)
      .setDepth(DEPTH.overlay);

    // Audio rows — ON/OFF toggle + volume cycler, same persisted settings
    // as the title screen's Settings overlay.
    this.addAudioRow(456, 'Music', 'music');
    this.addAudioRow(494, 'Sound FX', 'sfx');

    this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 18, 'ESC / P  resume      R  restart      Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const once = (event: string, action: () => void) => {
      this.input.keyboard?.on(event, (e: KeyboardEvent) => {
        if (e?.repeat) return;
        action();
      });
    };
    once('keydown-ESC', () => this.resume());
    once('keydown-P', () => this.resume());
    once('keydown-R', () => this.restart());
    once('keydown-Q', () => this.quit());
  }

  /**
   * One audio row: an ON/OFF pill plus a LOW/MEDIUM/HIGH volume cycler,
   * centred as a pair. `kind` picks the settings pair ('music' | 'sfx').
   */
  private addAudioRow(y: number, label: string, kind: 'music' | 'sfx'): void {
    const enabled = kind === 'music' ? () => settings.music : () => settings.sfx;
    const volume = kind === 'music' ? () => settings.musicVolume : () => settings.sfxVolume;
    const toggleW = 170;
    const volW = 120;
    const gap = 20;
    const pairLeft = GAME.WIDTH / 2 - (toggleW + gap + volW) / 2;
    const toggleX = pairLeft + toggleW / 2;
    const volX = pairLeft + toggleW + gap + volW / 2;

    const mkPill = (x: number, w: number) => {
      const box = this.add
        .rectangle(x, y, w, 30, 0x22304a, 0.9)
        .setStrokeStyle(1, 0x9fb4cc, 0.5)
        .setDepth(DEPTH.overlay)
        .setInteractive({ useHandCursor: true });
      const text = this.add
        .text(x, y, '', {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#dbe7ff',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
      box.on('pointerover', () => box.setFillStyle(0x2e3d55));
      box.on('pointerout', () => box.setFillStyle(0x22304a));
      return { box, text };
    };

    const toggle = mkPill(toggleX, toggleW);
    const refreshToggle = () => {
      const on = enabled();
      toggle.text.setText(`${label}:  ${on ? 'ON' : 'OFF'}`).setColor(on ? '#7ef2d0' : '#c98a8a');
    };
    refreshToggle();
    toggle.box.on('pointerdown', () => {
      if (kind === 'music') settings.toggleMusic();
      else settings.toggleSfx();
      applyAudioSettings();
      refreshToggle();
      playSfx(this, 'click', { volume: 0.4 });
    });

    const vol = mkPill(volX, volW);
    const refreshVol = () => vol.text.setText(`VOL: ${volume().toUpperCase()}`).setColor('#ffd166');
    refreshVol();
    vol.box.on('pointerdown', () => {
      settings.cycleVolume(kind === 'music' ? 'musicVolume' : 'sfxVolume');
      applyAudioSettings();
      refreshVol();
      playSfx(this, kind === 'music' ? 'click' : 'coin', { volume: 0.4 });
    });
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }

  private goHome(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.TITLE);
  }
}
