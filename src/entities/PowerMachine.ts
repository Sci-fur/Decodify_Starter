import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { gameState } from '@/systems/GameState';
import { playSfx } from '@/core/audio';
import type { GameScene } from '@/scenes/GameScene';
import type { SpawnSpec } from '@/types';

export type MachineKind = 'cannon' | 'jet';

/**
 * Animated super-power station placed in a level.
 *
 * - `cannon`: every ~2.4 s lobs a shell at the nearest enemy — a telegraphed
 *   blast that destroys it, awards score, and pops a "+50".
 * - `jet`: touch to grab a 5 s jetpack — hold jump to fly.
 *
 * Machines are static scenery with their own timers; they clean themselves
 * up on destroy.
 */
export class PowerMachine extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly kind: MachineKind;
  private fireEvent?: Phaser.Time.TimerEvent;
  private glow?: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number, kind: MachineKind) {
    super(scene, x, y, kind === 'cannon' ? TEX.machineCannon : TEX.machineJet);
    this.kind = kind;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    this.body.setSize(36, 36);
    this.body.setOffset(2, 2);

    // Pulsing aura so players notice it.
    this.glow = scene.add.graphics().setDepth(DEPTH.items - 1);
    this.drawGlow();
    scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.9, to: 0.35 },
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.once('destroy', () => this.glow?.destroy());

    // Gentle hover/bob for visibility.
    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 900 + Math.random() * 300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    if (kind === 'cannon') this.startCannon(scene);
    if (kind === 'jet') this.startJetPickup(scene);
  }

  private drawGlow(): void {
    if (!this.glow) return;
    this.glow.clear();
    const color = this.kind === 'cannon' ? 0xff6b6b : 0x5aa9f2;
    this.glow.fillStyle(color, 0.25);
    this.glow.fillCircle(this.x, this.y + 8, 30);
    this.glow.lineStyle(2, color, 0.5);
    this.glow.strokeCircle(this.x, this.y + 8, 30);
  }

  /* ------------------------------------------------------------- cannon */

  private startCannon(scene: GameScene): void {
    this.fireEvent = scene.time.addEvent({
      delay: 2400,
      loop: true,
      callback: () => this.fire(scene),
    });
    this.once('destroy', () => this.fireEvent?.remove(false));
  }

  private fire(scene: GameScene): void {
    // Telegraph, then blast the nearest enemy in range.
    this.setTintFill(0xffffff);
    scene.time.delayedCall(220, () => {
      this.clearTint();
      if (!this.active) return;

      const enemies = (scene.groups?.enemies?.getChildren() ?? []) as unknown as Array<{
        x: number;
        y: number;
        alive: boolean;
        kill: () => void;
      }>;
      let best: { x: number; y: number; alive: boolean; kill: () => void } | null = null;
      let bestDist = 460;
      for (const e of enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - this.x, e.y - this.y);
        if (d < bestDist) {
          bestDist = d;
          best = e;
        }
      }
      if (!best) return;

      // Explosion at the target.
      scene.burstPublic(best.x, best.y, 0xff6b6b, 14);
      best.kill();
      gameState.addScore(50);
      scene.scorePopup(best.x, best.y - 14, '+50');
    });
  }

  /* --------------------------------------------------------------- jet */

  private startJetPickup(scene: GameScene): void {
    scene.physics.add.overlap(scene.player, this, () => {
      const player = scene.player;
      player.jetUntil = scene.time.now + 5000;
      scene.scorePopup(this.x, this.y - 24, 'JETPACK!');
      scene.burstPublic(this.x, this.y, 0x5aa9f2, 12);
      playSfx(scene, 'spring', { volume: 0.7 });
      this.setVisible(false);
      this.body.enable = false;
      scene.time.delayedCall(6000, () => {
        if (this.active) {
          this.setVisible(true);
          this.body.enable = true;
        }
      });
    });
  }
}

export function createPowerMachine(scene: GameScene, spec: SpawnSpec): PowerMachine {
  const kind: MachineKind = spec.kind === 'jet' ? 'jet' : 'cannon';
  return new PowerMachine(scene, spec.x, spec.y, kind);
}
