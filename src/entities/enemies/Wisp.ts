import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A hovering spirit. No gravity — it patrols horizontally and bobs on a sine
 * wave, turning at walls and at the edges of the world.
 *
 * Place it in open air (a few tiles above the floor); it still collides with
 * solids, so embedding it in terrain makes it jitter. Stomp it like any enemy.
 */
export class Wisp extends Enemy {
  private dir = -1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.wisp);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 5);
    this.points = 150;
    this.speed = 55;
    scene.groups.enemies.add(this);

    // Group defaults re-apply gravity on add, so disable it last.
    this.body.setAllowGravity(false);
    this.body.setCollideWorldBounds(true);
  }

  protected tick(time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    this.setVelocityX(this.dir * this.speed);
    this.setVelocityY(Math.sin((time + this.x * 13) / 420) * 60);
    this.setFlipX(this.dir > 0);
  }
}
