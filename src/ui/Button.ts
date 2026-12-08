import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { playSfx } from '@/core/audio';

export interface ButtonOptions {
  width?: number;
  height?: number;
  primary?: boolean;
  onClick: () => void;
}

/**
 * A small labelled button used by the menus. Box + text in a container, with
 * hover/press feedback. Nothing fancy — easy to restyle.
 */
export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Rectangle;
  private labelText: Phaser.GameObjects.Text;
  private normal: number;
  private hover: number;
  private selected = false;

  constructor(scene: Phaser.Scene, x: number, y: number, label: string, options: ButtonOptions) {
    super(scene, x, y);

    const width = options.width ?? 240;
    const height = options.height ?? 46;
    this.normal = options.primary ? 0x2f9e6b : 0x2b3442;
    this.hover = options.primary ? 0x37bf80 : 0x3a465a;

    this.bg = scene.add.rectangle(0, 0, width, height, this.normal, 1).setOrigin(0.5);
    this.bg.setStrokeStyle(2, 0x000000, 0.18);

    this.labelText = scene.add
      .text(0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: '#f4f8ff',
      })
      .setOrigin(0.5);

    this.add([this.bg, this.labelText]);
    this.setSize(width, height);
    // Explicit hit area: Containers don't always infer one, and a missing
    // hitAreaCallback crashes Phaser's input manager. The rect is in local
    // space where (0,0) is the top-left — Phaser adds displayOrigin itself.
    this.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, width, height),
      Phaser.Geom.Rectangle.Contains,
      false,
    );
    if (this.input) this.input.cursor = 'pointer';

    this.on('pointerover', () => {
      this.bg.setFillStyle(this.hover);
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.add({ targets: this, scale: 1.04, duration: 120, ease: 'Sine.easeOut' });
    });
    this.on('pointerout', () => {
      this.bg.setFillStyle(this.selected ? this.hover : this.normal);
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.add({ targets: this, scale: 1, duration: 120, ease: 'Sine.easeOut' });
    });
    this.on('pointerdown', () => {
      playSfx(this.scene, 'click', { volume: 0.4 });
      this.bg.setFillStyle(this.normal);
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.add({
        targets: this,
        scale: 0.92,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      options.onClick();
    });

    scene.add.existing(this);
  }

  setSelected(selected: boolean): void {
    this.selected = selected;
    this.bg.setFillStyle(selected ? this.hover : this.normal);
    this.bg.setStrokeStyle(selected ? 3 : 2, 0xffffff, selected ? 0.55 : 0.18);
  }
}
