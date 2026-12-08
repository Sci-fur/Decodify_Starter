import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A hovering spirit. No gravity — it patrols horizontally inside a leash
 * around its spawn point, turns at walls, and bobs gently on a sine wave.
 *
 * Place it in open air (a few tiles above the floor); it still collides with
 * solids, so embedding it in terrain makes it jitter. Stomp it like any enemy.
 *
 * `range` (in tiles, default 8) is half the patrol width: the wisp turns
 * around before drifting further than `range` tiles from where it spawned.
 */
export class Wisp extends Enemy {
  private dir = -1;
  private readonly baseY: number;
  private readonly homeX: number;
  private readonly leash: number;

  constructor(scene: GameScene, x: number, y: number, rangeTiles = 8) {
    super(scene, x, y, TEX.wisp);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 5);
    this.points = 150;
    this.speed = 55;
    this.baseY = y;
    this.homeX = x;
    this.leash = Math.max(1, rangeTiles) * GAME.TILE_SIZE;
    scene.groups.enemies.add(this);

    // Group defaults re-apply gravity on add, so disable it last.
    this.body.setAllowGravity(false);
    this.body.setCollideWorldBounds(true);
  }

  protected tick(time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    // Stay inside the leash: turn back before drifting too far from spawn.
    if (this.x < this.homeX - this.leash) this.dir = 1;
    if (this.x > this.homeX + this.leash) this.dir = -1;

    this.setVelocityX(this.dir * this.speed);
    this.setVelocityY(0);
    this.y = this.baseY + Math.sin((time + this.x * 13) / 480) * 12;
    this.setFlipX(this.dir > 0);
  }
}
