import { Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR CHARACTER LIVES HERE                                       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * The hero sheet is 8 frames of 32×32 in this order:
 *
 *   0 idle | 1 2 3 4 run | 5 jump | 6 fall | 7 hurt
 *
 * To use your own art:
 *   1. draw/save a PNG with that exact layout (256×32)
 *   2. load it in PreloadScene:  this.load.spritesheet('my-hero', 'assets/hero.png', { frameWidth: 32, frameHeight: 32 })
 *   3. set `texture: 'my-hero'` below
 *
 * To change abilities, subclass Player and return it from `createPlayer`.
 * docs/EXTENDING.md walks through both.
 */
export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  // TODO(workshop): change this to your own spritesheet key (challenge 4).
  texture: 'hero',
  body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
  },
  runFrameRate: 12,
};

/**
 * Our hero: the stock controller plus a short horizontal dash.
 *
 * The dash is a burst of speed in the facing direction for DASH_MS, then a
 * cooldown. It overrides velocity *after* `super.update()` has applied normal
 * movement, so it wins every frame it is active and hands control back cleanly
 * when it ends. Works on the ground and in the air.
 */
const DASH_MS = 140;
const DASH_SPEED = 720;
const DASH_COOLDOWN_MS = 900;

class Skirmisher extends Player {
  private dashUntil = 0;
  private dashCooldownUntil = 0;
  private dashDir = 1;

  override update(time: number, delta: number): void {
    super.update(time, delta);
    if (this.dead) return;

    if (time < this.dashUntil) {
      this.body.setVelocityX(this.dashDir * DASH_SPEED);
      this.body.setVelocityY(0);
      return;
    }

    if (time < this.dashCooldownUntil || !input.consumeDash()) return;

    this.dashDir = this.direction;
    this.dashUntil = time + DASH_MS;
    this.dashCooldownUntil = time + DASH_MS + DASH_COOLDOWN_MS;
    this.body.setVelocityY(0);

    // Stretch along the dash direction, then snap back — cheap juice.
    // Scale stays unsigned: facing is handled by flipX, not negative scale.
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.35,
      scaleY: 0.75,
      duration: DASH_MS,
      ease: 'Quad.easeOut',
      onComplete: () => this.setScale(1, 1),
    });
  }
}

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new Skirmisher(scene, x, y, PLAYER_SPEC);
}
