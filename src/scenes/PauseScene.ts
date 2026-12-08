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

    // Audio toggles — circular icon buttons in one row under Home,
    // with a LOW/MEDIUM/HIGH volume cycler pill under each icon.
    const rowY = 452;
    this.addAudioIcon(GAME.WIDTH / 2 - 64, rowY, 'music', 'Music', () => settings.music, () => {
      settings.toggleMusic();
      applyAudioSettings();
    });
    this.addAudioIcon(GAME.WIDTH / 2 + 64, rowY, 'sfx', 'Sound', () => settings.sfx, () => {
      settings.toggleSfx();
      applyAudioSettings();
    });
    this.addVolumeCycler(GAME.WIDTH / 2 - 64, rowY + 58, 'music');
    this.addVolumeCycler(GAME.WIDTH / 2 + 64, rowY + 58, 'sfx');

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

  /** Circular icon toggle matching the menu Button palette. */
  private addAudioIcon(
    x: number,
    y: number,
    kind: 'music' | 'sfx',
    label: string,
    read: () => boolean,
    onToggle: () => void,
  ): void {
    const NORMAL = 0x2b3442;
    const HOVER = 0x3a465a;
    const ON_COLOR = kind === 'music' ? 0xffd166 : 0x7ef2d0;
    const OFF_COLOR = 0x5a6472;

    const c = this.add.container(x, y).setDepth(DEPTH.overlay);
    const bg = this.add.circle(0, 0, 26, NORMAL).setStrokeStyle(2, 0x9fb4cc, 0.5);
    const icon = this.add.graphics();
    const nameTag = this.add
      .text(0, 38, label, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);
    c.add([bg, icon, nameTag]);
    c.setSize(52, 52);
    c.setInteractive({
      // Input space is top-left origin (Phaser adds displayOrigin), so the
      // circle must be centred inside the 52x52 box, not at local (0,0).
      hitArea: new Phaser.Geom.Circle(26, 26, 26),
      hitAreaCallback: Phaser.Geom.Circle.Contains,
      useHandCursor: true,
    });

    const drawIcon = (on: boolean) => {
      icon.clear();
      const col = on ? ON_COLOR : OFF_COLOR;
      icon.lineStyle(2.5, col, 1);
      icon.fillStyle(col, 1);
      if (kind === 'music') {
        // Eighth note: note head + stem + flag.
        icon.fillEllipse(-6, 8, 12, 9);
        icon.fillRect(-1.5, -10, 3, 18);
        icon.fillTriangle(-1.5, -10, 10, -6, -1.5, -2);
        if (!on) this.drawSlash(icon);
      } else {
        // Speaker cone + sound waves (ON) or an X (OFF).
        icon.fillPoints(
          [new Phaser.Geom.Point(-12, -4), new Phaser.Geom.Point(-4, -8), new Phaser.Geom.Point(-4, 8), new Phaser.Geom.Point(-12, 4)],
          true,
        );
        icon.fillRect(-4, -8, 4, 16);
        if (on) {
          icon.lineStyle(2.5, col, 0.9);
          icon.beginPath();
          icon.arc(4, 0, 9, -0.9, 0.9);
          icon.strokePath();
          icon.beginPath();
          icon.arc(4, 0, 15, -0.8, 0.8);
          icon.strokePath();
        } else {
          this.drawSlash(icon);
        }
      }
    };

    const refresh = () => drawIcon(read());
    refresh();

    c.on('pointerover', () => {
      bg.setFillStyle(HOVER);
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, scale: 1.08, duration: 120, ease: 'Sine.easeOut' });
    });
    c.on('pointerout', () => {
      bg.setFillStyle(NORMAL);
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, scale: 1, duration: 120, ease: 'Sine.easeOut' });
    });
    c.on('pointerdown', () => {
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, scale: 0.9, duration: 70, yoyo: true, ease: 'Quad.easeOut' });
      onToggle();
      refresh();
      playSfx(this, 'click', { volume: 0.4 });
    });
  }

  /** Small pill under an audio icon that cycles its volume level. */
  private addVolumeCycler(x: number, y: number, kind: 'music' | 'sfx'): void {
    const volume = kind === 'music' ? () => settings.musicVolume : () => settings.sfxVolume;
    const box = this.add
      .rectangle(x, y, 104, 20, 0x22304a, 0.9)
      .setStrokeStyle(1, 0x9fb4cc, 0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true });
    const text = this.add
      .text(x, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    const refresh = () => text.setText(`VOL ${volume().toUpperCase()}`);
    refresh();
    box.on('pointerover', () => box.setFillStyle(0x2e3d55));
    box.on('pointerout', () => box.setFillStyle(0x22304a));
    box.on('pointerdown', () => {
      settings.cycleVolume(kind === 'music' ? 'musicVolume' : 'sfxVolume');
      applyAudioSettings();
      refresh();
      playSfx(this, 'click', { volume: 0.4 });
    });
  }

  /** Diagonal slash across the icon for the OFF state. */
  private drawSlash(icon: Phaser.GameObjects.Graphics): void {
    icon.lineStyle(3, 0x5a6472, 1);
    icon.lineBetween(-14, 14, 14, -14);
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
