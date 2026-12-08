import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { environmentTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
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
  private gearSpin?: Phaser.Tweens.Tween;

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
        stroke: '#1b2430',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000055', 6);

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
    // The interactive container never moves; only its visual children tween,
    // so the hit area stays perfectly still.
    const gear = this.add.container(884, 44).setSize(44, 44);
    const gearGlow = this.add.circle(0, 0, 24, 0xffd166, 0.14);
    const gearTeeth = this.add.graphics();
    this.drawGearTeeth(gearTeeth);
    const gearCore = this.add.graphics();
    this.drawGearCore(gearCore);
    gear.add([gearGlow, gearTeeth, gearCore]);

    // Radiation: teeth slowly orbit, glow breathes, core pulses.
    gearGlow.setDepth(0);
    this.tweens.add({
      targets: gearGlow,
      alpha: { from: 0.07, to: 0.22 },
      scale: { from: 0.85, to: 1.15 },
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: gearCore,
      scale: { from: 1, to: 1.07 },
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const spinTeeth = (duration: number) =>
      this.tweens.add({
        targets: gearTeeth,
        angle: 360,
        duration,
        repeat: -1,
      });
    this.gearSpin = spinTeeth(9000);

    gear.setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-22, -22, 44, 44),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    gear.on('pointerover', () => {
      gear.setScale(1.12);
      // Spin up on hover.
      this.gearSpin?.stop();
      this.gearSpin = spinTeeth(2200);
      this.tweens.add({ targets: gearGlow, alpha: 0.35, duration: 150 });
    });
    gear.on('pointerout', () => {
      gear.setScale(1);
      this.gearSpin?.stop();
      this.gearSpin = spinTeeth(9000);
      this.tweens.killTweensOf(gearGlow);
      this.tweens.add({
        targets: gearGlow,
        alpha: { from: 0.07, to: 0.22 },
        scale: { from: 0.85, to: 1.15 },
        duration: 1600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
    gear.on('pointerdown', () => {
      // Pop: golden particle burst + expanding flash ring.
      const px = 884;
      const py = 44;
      const burst = this.add.particles(px, py, 'particle', {
        speed: { min: 60, max: 180 },
        lifespan: 500,
        quantity: 14,
        scale: { start: 1.5, end: 0 },
        tint: [0xffd166, 0xffe9a8, 0xfff3c4],
      });
      burst.explode(14);
      this.time.delayedCall(600, () => burst.destroy());
      const flash = this.add.circle(px, py, 10, 0xfff3c4, 0.85).setDepth(DEPTH.overlay);
      this.tweens.add({
        targets: flash,
        scale: 4,
        alpha: 0,
        duration: 320,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy(),
      });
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

  /** Organic blob outline — wobbled ellipse, same trick as the world map. */
  private blobPoints(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    seed: number,
    wobble = 0.14,
  ): { x: number; y: number }[] {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = 1 + wobble * Math.sin(a * 3 + seed) + wobble * 0.5 * Math.sin(a * 5 + seed * 2.3);
      pts.push({ x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r });
    }
    return pts;
  }

  /** A parchment card with a miniature of the island world map. Click → level select. */
  private buildJourneyCard(): void {
    const x = 620;
    const y = 300;
    const w = 340;
    const h = 270;

    const card = this.add.container(x, y);

    // Neon border behind everything else in the card — pulses like a
    // charged energy field, brightens on hover.
    const neon = this.add.graphics();
    const drawNeon = () => {
      neon.clear();
      neon.lineStyle(4, 0x35e0ff, 0.9);
      neon.strokeRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 14);
    };
    drawNeon();
    this.tweens.add({
      targets: neon,
      alpha: { from: 0.35, to: 0.95 },
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const frame = this.add
      .rectangle(0, 0, w, h, 0x1c1710, 0.92)
      .setStrokeStyle(3, 0xd8b36a, 0.8);

    const label = this.add
      .text(0, -h / 2 + 22, 'JOURNEY', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(0, -h / 2 + 48, 'Select your map', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9b48a',
      })
      .setOrigin(0.5);

    // Mini map: sea, one blob island per world, pins, dotted path — a scaled
    // down version of LevelSelectScene's island chart.
    const g = this.add.graphics();
    const seaX = -w / 2 + 16;
    const seaY = -h / 2 + 64;
    const seaW = w - 32;
    const seaH = h - 64 - 70;
    const zoneColors = [0x3f6b35, 0x4a3a6b, 0x6b4a2f, 0x2f4a6b];
    const worldCount = WORLDS.length;
    const islandY = seaY + seaH / 2;

    // Island layout, computed up-front so the fog pass can reuse it. Islands
    // (including their sand rim) must stay fully inside the sea rectangle.
    const islands = WORLDS.map((world, wi) => {
      const spread = 88;
      const spacing = worldCount === 1 ? Infinity : (spread * 2) / (worldCount - 1);
      const cx = worldCount === 1 ? 0 : -spread + (wi * spread * 2) / (worldCount - 1);
      const rx = Math.min(112, seaW / 2 - 14 - Math.abs(cx), spacing * 0.5);
      const ry = 52;
      return { world, wi, cx, rx, ry, seed: wi * 7.3 + 1.7, color: zoneColors[wi % zoneColors.length] };
    });

    // Sea + wave glints.
    g.fillStyle(0x14324e, 1);
    g.fillRoundedRect(seaX, seaY, seaW, seaH, 14);
    for (let i = 0; i < 14; i++) {
      g.fillStyle(0x9fd0e8, 0.2);
      g.fillCircle(seaX + 14 + ((i * 67) % (seaW - 28)), seaY + 10 + ((i * 41) % (seaH - 20)), 1.8);
    }

    // Flatten levels across worlds for the dotted journey path.
    const pins: { x: number; y: number; level: (typeof WORLDS)[number]['levels'][number]; worldIndex: number }[] = [];
    islands.forEach(({ world, wi, cx, rx, ry, seed, color }) => {
      // Sand rim + grass island + coastline, same recipe as the big map.
      g.fillStyle(0xe3c286, 1);
      g.fillPoints(this.blobPoints(cx, islandY, rx + 8, ry + 8, seed), true);
      g.fillStyle(color, 1);
      g.fillPoints(this.blobPoints(cx, islandY, rx, ry, seed), true);
      g.lineStyle(1.5, 0xb98d4f, 0.6);
      g.strokePoints(this.blobPoints(cx, islandY, rx + 4, ry + 4, seed), true);

      // A couple of tiny trees for flavour.
      for (let k = 0; k < 4; k++) {
        const tx = cx - rx * 0.55 + k * rx * 0.36;
        const ty = islandY - ry * 0.35 + ((k * 23 + wi * 7) % 14);
        g.fillStyle(0x6b4a2f, 1);
        g.fillRect(tx - 1.5, ty - 3, 3, 6);
        g.fillStyle(0x2f6b33, 1);
        g.fillCircle(tx, ty - 7, 5);
      }

      // Level pins along a winding line on the island.
      const n = world.levels.length;
      world.levels.forEach((level, i) => {
        const t = n === 1 ? 0.5 : i / (n - 1);
        pins.push({
          x: cx - rx * 0.72 + t * rx * 1.44 + Math.sin(i * 1.7 + wi) * 6,
          y: islandY + Math.sin(i * 2.1 + wi * 0.8) * 18,
          level,
          worldIndex: wi,
        });
      });
    });

    // Dotted dirt path linking the pins in journey order.
    for (let i = 0; i < pins.length - 1; i++) {
      const a = pins[i];
      const b = pins[i + 1];
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        g.fillStyle(0xf0e2b8, 0.9);
        g.fillCircle(a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * 5, a.y + (b.y - a.y) * t, 1.6);
      }
    }

    // Pins: gold = unlocked, grey = locked (with a puff of fog).
    pins.forEach((pin) => {
      const unlocked = save.isUnlocked(pin.level.id);
      if (!unlocked) {
        g.fillStyle(0xb9c6dd, 0.5);
        g.fillEllipse(pin.x, pin.y - 2, 22, 14);
      }
      g.fillStyle(unlocked ? 0xffd166 : 0x8b93a3, 1);
      g.fillCircle(pin.x, pin.y, unlocked ? 5.5 : 5);
      g.lineStyle(1.5, 0x241a12, 0.8);
      g.strokeCircle(pin.x, pin.y, unlocked ? 5.5 : 5);
    });

    // Marker on the level the player is currently on.
    const current = pins.find((pin) => pin.level.id === gameState.currentLevelId);
    if (current) {
      g.lineStyle(2, 0x7ef2d0, 0.95);
      g.strokeCircle(current.x, current.y, 9);
    }

    // Fog over islands with nothing unlocked yet.
    islands.forEach(({ world, cx, rx, ry, seed }) => {
      if (world.levels.some((l) => save.isUnlocked(l.id))) return;
      g.fillStyle(0x9aa8c0, 0.4);
      g.fillPoints(this.blobPoints(cx, islandY, rx + 8, ry + 8, seed), true);
    });

    const play = this.add
      .text(0, h / 2 - 32, 'Open the map  →', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    card.add([neon, frame, label, sub, g, play]);
    card.setSize(w, h);
    card.setInteractive(new Phaser.Geom.Rectangle(0, 0, w, h), Phaser.Geom.Rectangle.Contains, false);
    if (card.input) card.input.cursor = 'pointer';
    card.on('pointerover', () => {
      frame.setStrokeStyle(3, 0xffd166, 0.95);
      this.tweens.killTweensOf(card);
      this.tweens.killTweensOf(neon);
      this.tweens.add({ targets: neon, alpha: 1, scale: 1.03, duration: 140 });
      this.tweens.add({ targets: card, scale: 1.03, duration: 140, ease: 'Sine.easeOut' });
    });
    card.on('pointerout', () => {
      frame.setStrokeStyle(3, 0xd8b36a, 0.8);
      this.tweens.killTweensOf(card);
      this.tweens.killTweensOf(neon);
      this.tweens.add({
        targets: neon,
        alpha: { from: 0.35, to: 0.95 },
        scale: 1,
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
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

  /** The 8 rotating gear teeth, drawn centred on (0, 0). */
  private drawGearTeeth(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xffd166, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.save();
      g.rotateCanvas(a);
      g.fillTriangle(10, -4, 18, 0, 10, 4);
      g.restore();
    }
  }

  /** The static sun disc + inner ring, drawn centred on (0, 0). */
  private drawGearCore(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(0xffe9a8, 1);
    g.fillCircle(0, 0, 13);
    g.lineStyle(2, 0x8a6a35, 1);
    g.strokeCircle(0, 0, 13);
    g.lineStyle(2, 0xb8860b, 1);
    g.strokeCircle(0, 0, 6);
    g.fillStyle(0xb8860b, 1);
    g.fillCircle(0, 0, 2.5);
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
