import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { environmentTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { WORLDS } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { settings } from '@/systems/Settings';
import { Button } from '@/ui/Button';
import { SettingsOverlay } from '@/ui/SettingsOverlay';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Generated in scripts/generate-audio.ts (`npm run audio`). All optional:
    // playback is guarded by cache.audio.exists, so a missing file is silent.
    const audio: Array<[string, string]> = [
      ['jump', 'audio/jump.wav'],
      ['coin', 'audio/coin.wav'],
      ['stomp', 'audio/stomp.wav'],
      ['spring', 'audio/spring.wav'],
      ['hurt', 'audio/hurt.wav'],
      ['death', 'audio/death.wav'],
      ['win', 'audio/win.wav'],
      ['click', 'audio/click.wav'],
      ['talk', 'audio/talk.wav'],
      ['music', 'audio/music.wav'],
    ];
    for (const [key, url] of audio) this.load.audio(key, url);

    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private menu: Array<{ button: Button; action: () => void }> = [];
  private menuIndex = 0;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    const theme = environmentTheme('meadow');
    createBackground(this, theme, GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;

    // --- title block -----------------------------------------------------
    this.add
      .text(centerX, 78, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000055', 12);

    this.add
      .text(centerX, 128, 'a platformer starter kit', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5);

    // --- vertical menu (left) --------------------------------------------
    const menuX = 190;
    this.addMenuButton(menuX, 218, 'Play', true, () => this.play());
    this.addMenuButton(menuX, 278, 'Journey', false, () => this.play());
    this.addMenuButton(menuX, 338, 'Help', false, () =>
      this.showPanel('HOW TO PLAY', [
        'A / D or arrows — move',
        'SPACE — jump (hold for higher)',
        'SHIFT / X — dash',
        'Walk into NPCs to talk',
        'Stomp enemies, grab coins, reach the flag',
      ]),
    );
    this.addMenuButton(menuX, 398, 'Credits', false, () =>
      this.showPanel('CREDITS', [
        'Decodify — Decode December hackathon build',
        'Engine: Phaser 3 + TypeScript + Vite',
        'Art: generated in code (src/core/textures.ts)',
        'Built on the Decodify starter kit',
      ]),
    );
    this.refreshMenuSelection();

    // --- journey card with mini map (right) -------------------------------
    this.buildJourneyCard();

    // --- sun-gear settings button (top-right) -----------------------------
    // Graphics has no usable hit area — an invisible Zone carries the input.
    this.drawSunGear(884, 44);
    const gearZone = this.add.zone(884, 44, 52, 52).setInteractive({ useHandCursor: true });
    gearZone.on('pointerover', () => gearZone.setScale(1.12));
    gearZone.on('pointerout', () => gearZone.setScale(1));
    gearZone.on('pointerdown', () => {
      new SettingsOverlay(this, () => undefined);
    });

    // --- footer ------------------------------------------------------------
    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 26, 'Workshop build 0.1   ·   R resets saved progress', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);

    const once = (event: string, action: () => void) => {
      this.input.keyboard?.on(event, (e: KeyboardEvent) => {
        if (e?.repeat) return;
        action();
      });
    };
    once('keydown-ENTER', () => this.activateMenu());
    once('keydown-SPACE', () => this.activateMenu());
    once('keydown-UP', () => this.moveMenu(-1));
    once('keydown-DOWN', () => this.moveMenu(1));
    once('keydown-R', () => this.resetProgress());
  }

  /** Register a menu entry: mouse-clickable and keyboard-selectable. */
  private addMenuButton(
    x: number,
    y: number,
    label: string,
    primary: boolean,
    action: () => void,
  ): void {
    const index = this.menu.length;
    const button = new Button(this, x, y, label, {
      width: 220,
      primary,
      onClick: () => {
        this.menuIndex = index;
        this.refreshMenuSelection();
        action();
      },
    });
    button.on('pointerover', () => {
      if (this.menuIndex !== index) {
        this.menuIndex = index;
        this.refreshMenuSelection();
      }
    });
    this.menu.push({ button, action });
  }

  private moveMenu(delta: number): void {
    if (this.menu.length === 0) return;
    this.menuIndex = (this.menuIndex + delta + this.menu.length) % this.menu.length;
    this.refreshMenuSelection();
  }

  private activateMenu(): void {
    this.menu[this.menuIndex]?.action();
  }

  private refreshMenuSelection(): void {
    this.menu.forEach((entry, i) => entry.button.setSelected(i === this.menuIndex));
  }

  /** A parchment card with a stylised world map. Click → level select. */
  private buildJourneyCard(): void {
    const x = 620;
    const y = 300;
    const w = 340;
    const h = 250;

    const card = this.add.container(x, y);

    const frame = this.add
      .rectangle(0, 0, w, h, 0x1c1710, 0.92)
      .setStrokeStyle(3, 0xd8b36a, 0.8);

    const label = this.add
      .text(0, -h / 2 + 20, 'JOURNEY', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(0, -h / 2 + 46, 'Select your map', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9b48a',
      })
      .setOrigin(0.5);

    // Mini map: terrain field, zone blobs, dotted path, level dots.
    const g = this.add.graphics();
    g.fillStyle(0x3d5a33, 1);
    g.fillRoundedRect(-w / 2 + 18, -h / 2 + 62, w - 36, h - 96, 10);
    g.fillStyle(0x527a44, 0.8);
    g.fillCircle(-70, 20, 46);
    g.fillCircle(60, -18, 38);
    g.fillCircle(96, 34, 30);

    const dots = WORLDS.flatMap((world) => world.levels);
    const px = (i: number) => -w / 2 + 46 + (i * (w - 92)) / Math.max(1, dots.length - 1);
    const py = (i: number) => [14, -16, 22, -6][i % 4] ?? 0;

    // Dotted dirt path linking the landmarks.
    for (let i = 0; i < dots.length - 1; i++) {
      const x0 = px(i);
      const y0 = py(i);
      const x1 = px(i + 1);
      const y1 = py(i + 1);
      for (let s = 0; s <= 9; s++) {
        const t = s / 9;
        g.fillStyle(0xf0e2b8, 0.9);
        g.fillCircle(x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * 8, y0 + (y1 - y0) * t, 2);
      }
    }

    dots.forEach((level, i) => {
      const unlocked = save.isUnlocked(level.id);
      g.fillStyle(unlocked ? 0xffd166 : 0x5a6472, 1);
      g.fillCircle(px(i), py(i), unlocked ? 7 : 6);
      g.lineStyle(2, 0x241a12, 0.7);
      g.strokeCircle(px(i), py(i), unlocked ? 7 : 6);
    });

    const play = this.add
      .text(0, h / 2 - 34, 'Open the map  →', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    card.add([frame, label, sub, g, play]);
    card.setSize(w, h);
    card.setInteractive(new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains, false);
    if (card.input) card.input.cursor = 'pointer';
    card.on('pointerover', () => {
      frame.setStrokeStyle(3, 0xffd166, 0.95);
      this.tweens.killTweensOf(card);
      this.tweens.add({ targets: card, scale: 1.03, duration: 140, ease: 'Sine.easeOut' });
    });
    card.on('pointerout', () => {
      frame.setStrokeStyle(3, 0xd8b36a, 0.8);
      this.tweens.killTweensOf(card);
      this.tweens.add({ targets: card, scale: 1, duration: 140, ease: 'Sine.easeOut' });
    });
    card.on('pointerdown', () => {
      this.tweens.killTweensOf(card);
      this.tweens.add({
        targets: card,
        scale: 0.95,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => this.play(),
      });
    });
    this.add.existing(card);
  }

  /** Sun disc with triangular gear teeth — the settings button. */
  private drawSunGear(x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(0xffd166, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.save();
      g.translateCanvas(x, y);
      g.rotateCanvas(a);
      g.fillTriangle(10, -4, 18, 0, 10, 4);
      g.restore();
    }
    g.fillStyle(0xffe9a8, 1);
    g.fillCircle(x, y, 13);
    g.lineStyle(2, 0x8a6a35, 1);
    g.strokeCircle(x, y, 13);
    g.lineStyle(2, 0xb8860b, 1);
    g.strokeCircle(x, y, 6);
    g.fillStyle(0xb8860b, 1);
    g.fillCircle(x, y, 2.5);
    return g;
  }

  /** Generic modal panel for Help / Credits. */
  private showPanel(title: string, lines: string[]): void {
    const w = 460;
    // Title (~64) + body lines (~26 each) + close row (~44) + padding.
    const h = 108 + lines.length * 26;
    const c = this.add.container(GAME.WIDTH / 2, GAME.HEIGHT / 2).setDepth(DEPTH.overlay + 10);

    const dim = this.add
      .rectangle(-GAME.WIDTH / 2, -GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.6)
      .setOrigin(0)
      .setInteractive();

    const panel = this.add.rectangle(0, 0, w, h, 0x101a2b, 0.97).setStrokeStyle(2, 0xffd166, 0.5);
    const head = this.add
      .text(0, -h / 2 + 32, title, {
        fontFamily: GAME.FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const body = this.add
      .text(0, -h / 2 + 68, lines.join('\n'), {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#eaf3ff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5, 0);

    const close = this.add
      .text(0, h / 2 - 26, 'Close  (ESC / click)', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);

    c.add([dim, panel, head, body, close]);
    this.add.existing(c);

    const dismiss = () => c.destroy();
    dim.on('pointerdown', dismiss);
    this.input.keyboard?.once('keydown-ESC', dismiss);
  }

  private play(): void {
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText('Workshop build 0.1   ·   R resets saved progress').setColor('#c9d6e8');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
