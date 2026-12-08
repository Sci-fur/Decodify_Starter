import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { playSfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private leaving = false;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data?: RunResult): void {
    // Scene instances are reused — reset the exit guard or buttons go dead
    // on every visit after the first.
    this.leaving = false;
    if (!data || typeof data.levelId !== 'string') {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }
    this.result = data;
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.buildBackdrop(complete);

    playSfx(this, complete ? 'win' : 'hurt', { volume: 0.6 });
    if (!complete) this.cameras.main.shake(350, 0.006);

    const title = this.add
      .text(GAME.WIDTH / 2, 118, complete ? 'LEVEL COMPLETE' : 'GAME OVER', {
        fontFamily: GAME.FONT,
        fontSize: '54px',
        fontStyle: 'bold',
        color: complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(0);
    this.tweens.add({
      targets: title,
      scale: 1,
      // Game over hits harder: longer wind-up, bigger overshoot.
      duration: complete ? 520 : 700,
      ease: 'Back.easeOut',
      delay: complete ? 80 : 150,
    });

    this.add
      .text(GAME.WIDTH / 2, 172, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setAlpha(0);
    this.tweens.add({
      targets: this.children.list[this.children.list.length - 1],
      alpha: 1,
      duration: 300,
      delay: 350,
    });

    // Star rating reveal (complete runs only).
    if (complete && level) {
      const totalCoins = (level.objects ?? []).filter((o) => o.type === 'coin').length;
      const stars =
        totalCoins === 0 ? 1 : data.coins >= totalCoins ? 3 : data.coins >= Math.ceil(totalCoins / 2) ? 2 : 1;
      for (let i = 0; i < stars; i++) {
        const star = this.add
          .text(GAME.WIDTH / 2 - 60 + i * 60, 208, '★', {
            fontFamily: GAME.FONT,
            fontSize: '44px',
            color: '#ffd166',
            stroke: '#7a5a12',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(DEPTH.overlay)
          .setScale(0);
        this.tweens.add({
          targets: star,
          scale: 1,
          duration: 380,
          ease: 'Back.easeOut',
          delay: 480 + i * 220,
        });
        this.tweens.add({
          targets: star,
          angle: { from: -18, to: 0 },
          duration: 380,
          delay: 480 + i * 220,
        });
      }
      // Confetti burst on 3 stars.
      if (stars === 3) {
        const emitter = this.add.particles(GAME.WIDTH / 2, 180, 'particle', {
          speed: { min: 120, max: 320 },
          angle: { min: 200, max: 340 },
          lifespan: 900,
          quantity: 0,
          scale: { start: 1.6, end: 0 },
          tint: [0xffd166, 0x7ef2d0, 0xef476f, 0x5aa9f2],
        });
        emitter.explode(60);
        this.time.delayedCall(1200, () => emitter.destroy());
      }
    }

    // Stats count up from zero.
    const statsY = 268;
    const mkStat = (label: string, value: number, y: number, suffix = '') => {
      const txt = this.add
        .text(GAME.WIDTH / 2 - 110, y, '', {
          fontFamily: GAME.MONO,
          fontSize: '18px',
          color: '#dbe7ff',
          align: 'left',
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay);
      const counter = { v: 0 };
      this.tweens.addCounter({
        from: 0,
        to: value,
        duration: 900,
        delay: 620,
        onUpdate: (tw) => {
          counter.v = Math.round(tw.getValue() ?? 0);
          txt.setText(`${label.padEnd(18)} ${counter.v}${suffix}`);
        },
      });
    };
    mkStat('Coins', data.coins, statsY);
    mkStat('Score', data.score, statsY + 30);
    if (complete) mkStat('Lives', data.lives, statsY + 60);

    if (complete && best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          358,
          `best on this level   ${best.coins} coins  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    const buttons: Button[] = [];
    const mkBtn = (y: number, label: string, opts: { primary?: boolean; onClick: () => void }) => {
      const b = new Button(this, GAME.WIDTH / 2, y, label, opts);
      b.setAlpha(0).setY(y + 26);
      this.tweens.add({
        targets: b,
        alpha: 1,
        y,
        duration: 320,
        ease: 'Back.easeOut',
        delay: 900 + buttons.length * 110,
      });
      buttons.push(b);
      return b;
    };

    if (complete && next) {
      mkBtn(412, `Next: ${next.name}`, { primary: true, onClick: () => this.transition(() => this.startNext(next.id)) });
      mkBtn(472, 'Retry this level', { onClick: () => this.transition(() => this.retry()) });
      // Pulsing halo behind Next to guide the player forward.
      const halo = this.add
        .ellipse(GAME.WIDTH / 2, 412, 300, 62, 0x2f9e6b, 0.22)
        .setDepth(DEPTH.overlay - 0.5)
        .setAlpha(0);
      this.tweens.add({
        targets: halo,
        alpha: { from: 0, to: 0.4 },
        duration: 900,
        delay: 1200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      mkBtn(412, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        // Arrow wrappers required — bare `this.retry`/`this.toSelect` lose
        // their receiver when transition() invokes the action later.
        onClick: () => this.transition(complete ? () => this.toSelect() : () => this.retry()),
      });
      mkBtn(472, 'Level select', { onClick: () => this.transition(() => this.toSelect()) });
      if (!complete) this.pulseButton(412);
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const once = (event: string, action: () => void) => {
      this.input.keyboard?.on(event, (e: KeyboardEvent) => {
        if (e?.repeat) return;
        action();
      });
    };
    once('keydown-ENTER', () => {
      if (complete && next) this.transition(() => this.startNext(next.id));
      else this.transition(() => this.toSelect());
    });
    once('keydown-ESC', () => this.transition(() => this.toSelect()));
    once('keydown-R', () => this.transition(() => this.retry()));
  }

  /** Animated backdrop: drifting glow orbs + rising embers. */
  private buildBackdrop(complete: boolean): void {
    const tint = complete ? 0x7ef2d0 : 0xff8a5c;
    const dim = complete ? 0x0d2b1f : 0x2b1210;

    // Two large soft orbs drifting on slow sine paths.
    for (let i = 0; i < 2; i++) {
      const orb = this.add
        .circle(GAME.WIDTH * (0.25 + i * 0.5), GAME.HEIGHT * 0.4, 190, tint, 0.05)
        .setDepth(DEPTH.background + 1);
      this.tweens.add({
        targets: orb,
        y: `+=${i === 0 ? 40 : -50}`,
        x: `+=${i === 0 ? 60 : -70}`,
        alpha: { from: 0.04, to: 0.09 },
        duration: 3600 + i * 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Rising embers.
    const embers = this.add.particles(0, GAME.HEIGHT + 10, 'particle', {
      x: { min: 0, max: GAME.WIDTH },
      speedY: { min: -60, max: -140 },
      speedX: { min: -20, max: 20 },
      lifespan: 6000,
      frequency: 350,
      quantity: 1,
      scale: { start: 1.4, end: 0 },
      alpha: { start: 0.7, end: 0 },
      tint: [tint, 0xffd166],
    });
    embers.setDepth(DEPTH.background + 2);

    // Vignette-ish bottom shade for depth.
    this.add
      .rectangle(0, GAME.HEIGHT, GAME.WIDTH, 120, dim, 0.5)
      .setOrigin(0, 1)
      .setDepth(DEPTH.background + 3);
  }

  /** Pulsing halo behind a button to draw the eye. */
  private pulseButton(y: number): void {
    const halo = this.add
      .ellipse(GAME.WIDTH / 2, y, 300, 62, 0x2f9e6b, 0.22)
      .setDepth(DEPTH.overlay - 0.5)
      .setAlpha(0);
    this.tweens.add({
      targets: halo,
      alpha: { from: 0, to: 0.4 },
      duration: 900,
      delay: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Zoom + fade out, then run the scene transition. */
  private transition(action: () => void): void {
    if (this.leaving) return;
    this.leaving = true;
    playSfx(this, 'click', { volume: 0.5, detune: 200 });

    const veil = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0)
      .setOrigin(0)
      .setDepth(DEPTH.overlay + 10);
    this.tweens.add({ targets: veil, alpha: 1, duration: 220, ease: 'Quad.easeIn' });
    this.cameras.main.zoomTo(1.08, 240, 'Sine.easeIn');
    this.time.delayedCall(240, action);
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
