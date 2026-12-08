import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { playSfx } from '@/core/audio';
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

    mk(232, 'Resume', { primary: true, onClick: () => this.resume() });
    mk(292, 'Restart level', { onClick: () => this.restart() });
    mk(352, 'Quit to level select', { onClick: () => this.quit() });

    this.add
      .text(GAME.WIDTH / 2, 424, 'ESC / P  resume      R  restart      Q  quit', {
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
}
