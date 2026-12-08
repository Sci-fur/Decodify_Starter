import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { PLAYER_SPEC } from '@/content/player';
import { TEX } from '@/core/textures';
import { WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { SettingsOverlay } from '@/ui/SettingsOverlay';
import type { LevelDef } from '@/types';

interface MapEntry {
  level: LevelDef;
  world: World;
  worldIndex: number;
  /** Position in map (world) coordinates. */
  x: number;
  y: number;
  /** Flat index across all worlds — keyboard selection order. */
  index: number;
}

const SEA_W = 1040;
const MAP_H = 660;
const LANE_Y = [300, 435];

/** Island silhouette + palette per level theme — hill, crag, camp, night. */
const ISLAND_STYLES: Record<string, { rx: number; ry: number; wobble: number; grass: number }> = {
  meadow: { rx: 170, ry: 95, wobble: 0.1, grass: 0x4e9a4e },
  dusk: { rx: 150, ry: 110, wobble: 0.16, grass: 0x6b4a7e },
  cave: { rx: 130, ry: 125, wobble: 0.22, grass: 0x5a5f7d },
  night: { rx: 155, ry: 100, wobble: 0.13, grass: 0x2f3a5e },
};
const ISLAND_SAND = 0xe3c286;
const FALLBACK_STYLE = ISLAND_STYLES.meadow;

/**
 * Level select as a fantasy world map: pan with drag, zoom with the wheel,
 * click a landmark for its card. Locked levels sit under fog; bests show as
 * stars. Keyboard shortcuts (arrows / ENTER / digits / U / ESC) still work.
 */
export class LevelSelectScene extends Phaser.Scene {
  private entries: MapEntry[] = [];
  private mapRoot!: Phaser.GameObjects.Container;
  private selectionMarker!: Phaser.GameObjects.Graphics;
  private selected = 0;
  private markerFromKeyboard = false;
  private dragging = false;
  private dragStart = { x: 0, y: 0, mx: 0, my: 0 };
  private card?: Phaser.GameObjects.Container;
  private pathPts: { x: number; y: number }[] = [];
  private pathSparks: Phaser.GameObjects.Arc[] = [];

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.entries = [];
    this.buildEntries();

    // Parchment backdrop.
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x141021, 1)
      .setOrigin(0)
      .setScrollFactor(0);

    this.mapRoot = this.add.container(0, 0);
    this.drawMap();
    this.fitView();

    this.selectionMarker = this.add.graphics().setDepth(DEPTH.overlay);

    this.bindInput();
    this.drawJournalBar();

    // Start the selection on the player's current position on the map.
    const avatarIndex = this.avatarIndex();
    this.select(avatarIndex >= 0 ? avatarIndex : 0);
    this.drawAvatar();

    const once = (event: string, action: () => void) => {
      this.input.keyboard?.on(event, (e: KeyboardEvent) => {
        if (e?.repeat) return;
        action();
      });
    };
    once('keydown-LEFT', () => this.move(-1));
    once('keydown-RIGHT', () => this.move(1));
    once('keydown-UP', () => this.move(-1));
    once('keydown-DOWN', () => this.move(1));
    once('keydown-ENTER', () => this.startSelected());
    once('keydown-SPACE', () => this.startSelected());
    once('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    once('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (event.repeat) return;
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.entries.length) {
        this.markerFromKeyboard = true;
        this.select(index);
        this.startSelected();
      }
    });
  }

  /* ------------------------------------------------------------ layout */

  private buildEntries(): void {
    // Journey order across all worlds, then scattered as islands on two
    // serpentine lanes — every level gets its own island.
    const flat: { level: LevelDef; world: World; worldIndex: number }[] = [];
    WORLDS.forEach((world, worldIndex) =>
      world.levels.forEach((level) => flat.push({ level, world, worldIndex })),
    );
    const n = flat.length;
    flat.forEach((item, i) => {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const lane = i % LANE_Y.length;
      const cx = 210 + t * (SEA_W - 420) + Math.sin(i * 2.3) * 24;
      const cy = LANE_Y[lane] + Math.cos(i * 1.7) * 30;
      this.entries.push({ ...item, x: cx, y: cy, index: i });
    });
  }

  /** Organic blob outline — wobbled ellipse used for island shores. */
  private blobPoints(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    seed: number,
    wobble = 0.14,
  ): { x: number; y: number }[] {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const r = 1 + wobble * Math.sin(a * 3 + seed) + wobble * 0.5 * Math.sin(a * 5 + seed * 2.3);
      pts.push({ x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r });
    }
    return pts;
  }

  private drawMap(): void {
    const g = this.add.graphics();
    // Text can't live inside Graphics — staged here, added after `g`.
    const overlayTexts: Phaser.GameObjects.Text[] = [];

    // Sea — one continuous chart sheet.
    g.fillStyle(0x14324e, 1);
    g.fillRect(0, 0, SEA_W, MAP_H);
    g.fillStyle(0x1a4066, 0.5);
    g.fillRect(0, 0, SEA_W, MAP_H / 2);
    for (let i = 0; i < 48; i++) {
      g.fillStyle(0x9fd0e8, 0.16);
      g.fillCircle((i * 173 + 40) % SEA_W, (i * 97 + 25) % MAP_H, 2.5);
    }
    // Darker vignette so the sheet edge reads as a map border.
    g.lineStyle(12, 0x0b1d33, 0.5);
    g.strokeRect(6, 6, SEA_W - 12, MAP_H - 12);

    // World name banners along the top margin of the sea.
    WORLDS.forEach((world, wi) => {
      const bx = SEA_W / 2 + (wi - (WORLDS.length - 1) / 2) * 340;
      overlayTexts.push(
        this.add
          .text(bx, 46, world.name.toUpperCase(), {
            fontFamily: GAME.FONT,
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#f4e3b2',
            stroke: '#1b2430',
            strokeThickness: 4,
          })
          .setOrigin(0.5, 0),
      );
    });

    // One island per level — silhouette and palette follow the level theme.
    this.entries.forEach((entry) => this.drawIsland(g, entry));

    // Dotted sailing route through every island, in journey order.
    this.pathPts = [];
    for (let i = 0; i < this.entries.length - 1; i++) {
      const a = this.entries[i];
      const b = this.entries[i + 1];
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const mx = a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * 26;
        const my = a.y + (b.y - a.y) * t + Math.cos(t * Math.PI) * 10;
        g.fillStyle(0xd8b36a, 0.85);
        g.fillCircle(mx, my, 3.2);
        this.pathPts.push({ x: mx, y: my });
      }
    }

    // Sea sparkles — gentle twinkle over open water.
    this.add.particles(0, 0, 'particle', {
      emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(
        new Phaser.Geom.Rectangle(0, MAP_H * 0.12, SEA_W, MAP_H * 0.82),
      ),
      lifespan: 2600,
      frequency: 500,
      quantity: 1,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.7, end: 0 },
      tint: 0x9fd0e8,
    }).setDepth(DEPTH.items).setScrollFactor(0);

    // Background must sit UNDER the landmarks — adding g last once painted
    // the opaque parchment over every pin and hid all names.
    this.mapRoot.add(g);
    overlayTexts.forEach((t) => this.mapRoot.add(t));
    this.entries.forEach((entry) => this.mapRoot.add(this.buildLandmark(entry)));

    // Two "sailing sparks" flowing along the dotted route.
    if (this.pathPts.length > 1) {
      this.pathSparks = [0, 1].map((offset) => {
        const spark = this.add.circle(0, 0, 4, 0xfff3c4, 0.95).setDepth(DEPTH.items + 1);
        const state = { i: offset * Math.floor(this.pathPts.length / 2) };
        this.time.addEvent({
          delay: 30,
          loop: true,
          callback: () => {
            state.i = (state.i + 1) % this.pathPts.length;
            const p = this.pathPts[state.i];
            spark.setPosition(this.mapRoot.x + p.x * this.mapRoot.scaleX, this.mapRoot.y + p.y * this.mapRoot.scaleY);
            spark.setScale(1.4);
            this.tweens.add({ targets: spark, scale: 0.6, alpha: 0.4, duration: 300 });
          },
        });
        return spark;
      });
    }
  }

  /** A single level's island: themed shape, sand rim, accent, decor, fog. */
  private drawIsland(g: Phaser.GameObjects.Graphics, entry: MapEntry): void {
    const st = ISLAND_STYLES[entry.level.theme ?? ''] ?? FALLBACK_STYLE;
    const { x: cx, y: cy } = entry;
    const seed = entry.index * 3.71 + entry.worldIndex * 1.37;
    const { rx, ry } = st;

    // Sand rim, grass top, soft inner light.
    g.fillStyle(ISLAND_SAND, 1);
    g.fillPoints(this.blobPoints(cx, cy, rx + 22, ry + 22, seed), true);
    g.fillStyle(st.grass, 1);
    g.fillPoints(this.blobPoints(cx, cy, rx, ry, seed), true);
    g.fillStyle(0xffffff, 0.07);
    g.fillPoints(this.blobPoints(cx - rx * 0.15, cy - ry * 0.2, rx * 0.55, ry * 0.5, seed * 0.5), true);

    // Theme accent — the "concept" detail on each island.
    const theme = entry.level.theme ?? 'meadow';
    if (theme === 'meadow') {
      // Little home: cabin with a pitched roof.
      const hx = cx - rx * 0.4;
      const hy = cy - ry * 0.3;
      g.fillStyle(0xa06a3c, 1);
      g.fillRect(hx - 9, hy - 8, 18, 14);
      g.fillStyle(0x7c4a26, 1);
      g.fillTriangle(hx - 13, hy - 8, hx + 13, hy - 8, hx, hy - 25);
      g.fillStyle(0x5aa9f2, 1);
      g.fillRect(hx - 3, hy - 2, 6, 8);
    } else if (theme === 'cave') {
      // Rocky crags.
      for (const [ox, s] of [
        [-0.42, 20],
        [0.48, 16],
      ] as const) {
        const px = cx + ox * rx;
        const py = cy - ry * 0.32;
        g.fillStyle(0x3a3d5c, 1);
        g.fillTriangle(px - s, py, px + s, py, px, py - s * 1.6);
        g.fillStyle(0x8f7bd8, 0.8);
        g.fillTriangle(px - s * 0.3, py - s, px, py - s * 1.6, px + s * 0.3, py - s);
      }
    } else if (theme === 'night') {
      // Crescent moon.
      const mx = cx + rx * 0.45;
      const my = cy - ry * 0.42;
      g.fillStyle(0xf4f0d8, 1);
      g.fillCircle(mx, my, 9);
      g.fillStyle(st.grass, 1);
      g.fillCircle(mx + 4, my - 3, 8);
    } else {
      // Dusk: campfire.
      const fx = cx + rx * 0.45;
      const fy = cy - ry * 0.34;
      g.fillStyle(0x6b4a2f, 1);
      g.fillRect(fx - 2, fy - 2, 4, 9);
      g.fillStyle(0xe38f5c, 1);
      g.fillTriangle(fx - 4, fy - 2, fx + 4, fy - 2, fx, fy - 11);
      g.fillStyle(0xf7d08a, 1);
      g.fillCircle(fx, fy - 6, 2);
    }

    // Trees and rocks on the upper half, clear of the central pin + tag.
    const decor: [number, number, 'tree' | 'rock'][] = [
      [-0.52, -0.18, 'tree'],
      [0.5, -0.28, 'tree'],
      [-0.12, -0.55, 'rock'],
    ];
    for (const [ox, oy, kind] of decor) {
      const px = cx + ox * rx;
      const py = cy + oy * ry;
      if (kind === 'rock') {
        g.fillStyle(0x8d939e, 1);
        g.fillEllipse(px, py, 15, 9);
      } else {
        g.fillStyle(0x6b4a2f, 1);
        g.fillRect(px - 2, py - 4, 4, 9);
        g.fillStyle(0x2f6b33, 1);
        g.fillCircle(px, py - 11, 9);
        g.fillCircle(px - 6, py - 7, 6.5);
        g.fillCircle(px + 6, py - 7, 6.5);
      }
    }

    // Dotted coastline.
    g.lineStyle(2, 0xb98d4f, 0.5);
    g.strokePoints(this.blobPoints(cx, cy, rx + 11, ry + 11, seed), true);

    // Locked islands sit under fog.
    if (!save.isUnlocked(entry.level.id)) {
      g.fillStyle(0xb9c6dd, 0.4);
      g.fillPoints(this.blobPoints(cx, cy, rx, ry, seed), true);
    }
  }

  /** A location pin plus a parchment name tag for one level. */
  private buildLandmark(entry: MapEntry): Phaser.GameObjects.Container {
    const { level, x, y } = entry;
    const unlocked = save.isUnlocked(level.id);
    const c = this.add.container(x, y);

    // Measure the label first so the parchment tag can wrap it exactly.
    const label = this.add
      .text(0, 0, `${level.id} · ${level.name}`, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
      });
    const tagW = Math.ceil(label.width) + 20;
    const tagH = 30;
    label.destroy();

    const gg = this.add.graphics();
    const body = unlocked ? 0xffd166 : 0x8b93a3;
    const dark = unlocked ? 0x8a6a35 : 0x4b5563;

    // Ground shadow.
    gg.fillStyle(0x000000, 0.28);
    gg.fillEllipse(0, 3, 44, 10);

    // Pin: round head + tapered point touching the ground at (0, 0).
    gg.fillStyle(body, 1);
    gg.fillCircle(0, -22, 14);
    gg.fillTriangle(-10, -13, 10, -13, 0, -1);
    gg.lineStyle(2, dark, 1);
    gg.strokeCircle(0, -22, 14);
    gg.lineBetween(-10, -13, 0, -1);
    gg.lineBetween(10, -13, 0, -1);

    // Parchment name tag under the pin — the readable part of the marker.
    const tagY = 10;
    gg.fillStyle(0x2a2118, 0.85);
    gg.fillRoundedRect(-tagW / 2 - 2, tagY - 2, tagW + 4, tagH + 4, 8);
    gg.fillStyle(unlocked ? 0xf4e3b2 : 0xb9c2cf, 1);
    gg.fillRoundedRect(-tagW / 2, tagY, tagW, tagH, 7);
    gg.lineStyle(1.5, dark, 0.9);
    gg.strokeRoundedRect(-tagW / 2, tagY, tagW, tagH, 7);

    const name = this.add
      .text(0, tagY + tagH / 2, `${level.id} · ${level.name}`, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#3a2c14' : '#4b5563',
      })
      .setOrigin(0.5);

    // Stars for bests, tucked under the tag.
    const stars = this.starCount(level);
    const starText = this.add
      .text(0, tagY + tagH + 8, stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '—', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: stars === 3 ? '#ffd166' : stars > 0 ? '#e8c56a' : '#5a6472',
        stroke: '#141021',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0);

    c.add([gg, name, starText]);

    // Fog over locked pins and their tags.
    if (!unlocked) {
      const fog = this.add.graphics();
      fog.fillStyle(0xb9c6dd, 0.5);
      fog.fillEllipse(0, 8, Math.max(112, tagW + 26), 92);
      fog.fillStyle(0xd5deea, 0.35);
      fog.fillEllipse(-16, -18, 36, 20);
      fog.fillEllipse(18, 4, 30, 16);
      c.add(fog);
    }

    // Ambient life: pin+tag+stars bob gently; stars pop in staggered on open.
    this.tweens.add({
      targets: c,
      y: y + 4,
      duration: 2100 + (entry.index % 5) * 160,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    if (stars > 0) {
      starText.setScale(0);
      this.tweens.add({
        targets: starText,
        scale: 1,
        duration: 300,
        ease: 'Back.easeOut',
        delay: 500 + entry.index * 90,
      });
    }
    return c;
  }

  private starCount(level: LevelDef): number {
    const best = save.bestFor(level.id);
    if (!best) return 0;
    const totalCoins = (level.objects ?? []).filter((o) => o.type === 'coin').length;
    if (totalCoins === 0) return 1;
    if (best.coins >= totalCoins) return 3;
    if (best.coins >= Math.ceil(totalCoins * 0.5)) return 2;
    return 1;
  }

  private drawAvatar(): void {
    const index = this.avatarIndex();
    if (index < 0) return;
    const e = this.entries[index];
    // Stand beside the pin, on the ground point.
    const avatar = this.add
      .sprite(e.x + 34, e.y - 34, PLAYER_SPEC.texture, 0)
      .setScale(1.6)
      .setDepth(DEPTH.player);
    avatar.play('player-idle');
    this.mapRoot.add(avatar);
    const tag = this.add
      .text(e.x + 34, e.y - 62, 'YOU', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);
    this.mapRoot.add(tag);
  }

  private avatarIndex(): number {
    const current = this.entries.findIndex((e) => e.level.id === gameState.currentLevelId);
    if (current >= 0) return current;
    // Otherwise stand at the last unlocked level.
    for (let i = this.entries.length - 1; i >= 0; i--) {
      if (save.isUnlocked(this.entries[i].level.id)) return i;
    }
    return -1;
  }

  /* -------------------------------------------------------------- input */

  private bindInput(): void {
    // Wheel zoom around the pointer.
    this.input.on(
      'wheel',
      (_p: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
      const pointer = this.input.activePointer;
      const old = this.mapRoot.scaleX;
      const next = Phaser.Math.Clamp(old * (dy > 0 ? 0.9 : 1.11), 0.45, 1.7);
      const wx = (pointer.x - this.mapRoot.x) / old;
      const wy = (pointer.y - this.mapRoot.y) / old;
      this.mapRoot.setScale(next);
      this.mapRoot.x = pointer.x - wx * next;
      this.mapRoot.y = pointer.y - wy * next;
    });

    // Drag to pan; click (no drag) selects a landmark.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragging = false;
      this.dragStart = { x: p.x, y: p.y, mx: this.mapRoot.x, my: this.mapRoot.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > 8) this.dragging = true;
      if (this.dragging) {
        this.mapRoot.x = this.dragStart.mx + dx;
        this.mapRoot.y = this.dragStart.my + dy;
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragging) {
        this.dragging = false;
        return;
      }
      this.clickAt(p.x, p.y);
    });
  }

  private clickAt(sx: number, sy: number): void {
    const s = this.mapRoot.scaleX;
    const mx = (sx - this.mapRoot.x) / s;
    const my = (sy - this.mapRoot.y) / s;

    let best = -1;
    let bestDist = 75;
    this.entries.forEach((e, i) => {
      const d = Math.hypot(e.x - mx, e.y - my);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });

    this.markerFromKeyboard = false;
    if (best >= 0) {
      this.select(best);
      // Pin pop: particle burst at the landmark.
      const e = this.entries[best];
      const sx = this.mapRoot.x + e.x * this.mapRoot.scaleX;
      const sy = this.mapRoot.y + (e.y - 30) * this.mapRoot.scaleY;
      const burst = this.add.particles(sx, sy, 'particle', {
        speed: { min: 50, max: 160 },
        lifespan: 450,
        quantity: 12,
        scale: { start: 1.4, end: 0 },
        tint: save.isUnlocked(e.level.id) ? 0xffd166 : 0x8b93a3,
      });
      burst.explode(12);
      this.time.delayedCall(500, () => burst.destroy());
      this.openCard(e);
    } else {
      this.select(-1);
    }
  }

  /* ----------------------------------------------------------- selection */

  private select(index: number): void {
    if (this.entries.length === 0) return;
    this.selected = index >= 0 ? Phaser.Math.Clamp(index, 0, this.entries.length - 1) : -1;
    this.drawSelectionMarker();
  }

  private move(delta: number): void {
    if (this.entries.length === 0) return;
    this.markerFromKeyboard = true;
    const base = this.selected < 0 ? 0 : this.selected;
    this.select((base + delta + this.entries.length) % this.entries.length);
  }

  private drawSelectionMarker(): void {
    const g = this.selectionMarker;
    g.clear();
    // The triangle caret only appears while navigating with the keyboard —
    // on the map it reads as a stray marker stuck to a pin.
    if (this.selected < 0 || !this.markerFromKeyboard) return;
    const e = this.entries[this.selected];
    const x = this.mapRoot.x + e.x * this.mapRoot.scaleX;
    const y = this.mapRoot.y + (e.y - 42) * this.mapRoot.scaleY;
    // Glowing aura around the selected island.
    g.lineStyle(4, 0x35e0ff, 0.75);
    g.strokeEllipse(x, this.mapRoot.y + e.y * this.mapRoot.scaleY, 150 * this.mapRoot.scaleX, 90 * this.mapRoot.scaleY);
    g.fillStyle(0xffd166, 0.95);
    g.fillTriangle(x, y - 10, x - 8, y + 4, x + 8, y + 4);
    g.lineStyle(2, 0x241a12, 0.8);
    g.strokeTriangle(x, y - 10, x - 8, y + 4, x + 8, y + 4);
  }

  private startSelected(): void {
    const entry = this.entries[this.selected];
    if (!entry) return;
    if (!save.isUnlocked(entry.level.id)) {
      this.cameras.main.shake(120, 0.004);
      return;
    }
    gameState.startRun(entry.level.id);
    this.scene.start(SCENES.GAME, { levelId: entry.level.id });
  }

  /* --------------------------------------------------------- level card */

  private openCard(entry: MapEntry): void {
    this.card?.destroy();
    const { level } = entry;
    const unlocked = save.isUnlocked(level.id);
    const best = save.bestFor(level.id);

    const c = this.add.container(GAME.WIDTH / 2, GAME.HEIGHT / 2).setDepth(DEPTH.overlay + 5);
    const w = 380;
    const h = 250;

    const dim = this.add
      .rectangle(-GAME.WIDTH / 2, -GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.45)
      .setOrigin(0)
      .setInteractive();
    dim.on('pointerdown', () => this.closeCard());

    const panel = this.add.rectangle(0, 0, w, h, 0x141021, 0.97).setStrokeStyle(2, 0xd8b36a, 0.8);
    const title = this.add
      .text(0, -h / 2 + 30, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: unlocked ? '#ffd166' : '#8b93a3',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(0, -h / 2 + 62, `${level.id}  ·  ${entry.world.name}${unlocked ? '' : '  ·  LOCKED'}`, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9b48a',
      })
      .setOrigin(0.5);

    const stars = this.starCount(level);
    const starLine = this.add
      .text(0, -h / 2 + 96, stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'No stars yet', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: stars === 3 ? '#ffd166' : '#e8c56a',
      })
      .setOrigin(0.5);

    const bestLine = this.add
      .text(
        0,
        -h / 2 + 126,
        best ? `best  ${best.coins} coins  ·  ${best.score} pts` : unlocked ? 'not played yet' : 'defeat the previous level',
        {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#b9c9dd',
        },
      )
      .setOrigin(0.5);

    const playBtn = this.add
      .text(0, h / 2 - 60, unlocked ? 'PLAY  →' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#6b7280',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: unlocked });
    if (unlocked) {
      playBtn.on('pointerdown', () => {
        gameState.startRun(level.id);
        this.scene.start(SCENES.GAME, { levelId: level.id });
      });
      playBtn.on('pointerover', () => playBtn.setColor('#b7f0c8'));
      playBtn.on('pointerout', () => playBtn.setColor('#7ef2d0'));
    }

    const closeTxt = this.add
      .text(0, h / 2 - 28, 'Close', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeTxt.on('pointerdown', () => this.closeCard());

    // Breathing glow behind PLAY so it reads as the primary action.
    const playGlow = unlocked
      ? this.add
          .ellipse(0, h / 2 - 60, 200, 48, 0x2f9e6b, 0.28)
          .setAlpha(0)
      : undefined;
    if (playGlow) {
      this.tweens.add({
        targets: playGlow,
        alpha: { from: 0, to: 0.4 },
        duration: 900,
        delay: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    c.add([dim, panel, title, sub, starLine, bestLine, ...(playGlow ? [playGlow] : []), playBtn, closeTxt]);

    // Entrance: spring scale-up + fade, then stagger the content in.
    c.setScale(0.8).setAlpha(0);
    this.tweens.add({ targets: c, scale: 1, duration: 380, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 1, duration: 220 });

    const stagger = [title, sub, starLine, bestLine, playBtn, closeTxt];
    stagger.forEach((obj, i) => {
      obj.setAlpha(0);
      this.tweens.add({ targets: obj, alpha: 1, duration: 220, delay: 160 + i * 80 });
    });

    this.add.existing(c);
    this.card = c;
  }

  private closeCard(): void {
    const c = this.card;
    if (!c) return;
    this.card = undefined;
    // Smooth exit: shrink + fade, then destroy. Input stays intact — the
    // container's interactive children keep their hit areas throughout.
    this.tweens.killTweensOf(c);
    this.tweens.add({
      targets: c,
      scale: 0.9,
      alpha: 0,
      duration: 160,
      ease: 'Quad.easeIn',
      onComplete: () => c.destroy(),
    });
  }

  /* ------------------------------------------------------------- chrome */

  private fitView(): void {
    const mapH = MAP_H;
    // Centre the whole sea (and its islands) in the area above the journal bar.
    const availH = GAME.HEIGHT - 46;
    const scale = Phaser.Math.Clamp(
      Math.min(GAME.WIDTH / SEA_W, availH / mapH) * 0.96,
      0.4,
      1.4,
    );
    this.mapRoot.setScale(scale);
    this.mapRoot.x = (GAME.WIDTH - SEA_W * scale) / 2;
    this.mapRoot.y = (availH - mapH * scale) / 2;
  }

  private drawJournalBar(): void {
    const g = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.hud);
    g.fillStyle(0x0b1220, 0.72);
    g.fillRect(0, GAME.HEIGHT - 46, GAME.WIDTH, 46);
    g.lineStyle(1, 0xd8b36a, 0.35);
    g.lineBetween(0, GAME.HEIGHT - 46, GAME.WIDTH, GAME.HEIGHT - 46);

    this.add
      .text(16, GAME.HEIGHT - 23, 'Drag to pan   ·   Scroll to zoom   ·   Click a pin', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#dbe7ff',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 16, GAME.HEIGHT - 23, '← → select   ENTER play   1-9 quick   U unlock all   ESC back', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(1, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    // Title banner top-left, journal style.
    this.add
      .text(16, 18, 'WORLD MAP', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#1b2430',
        strokeThickness: 5,
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    // Clickable HOME button under the title — back to the landing page.
    const home = this.add
      .text(18, 58, '⌂  HOME', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#1b2430',
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    home.on('pointerover', () => home.setColor('#fff0b8'));
    home.on('pointerout', () => home.setColor('#ffd166'));
    home.on('pointerdown', () => this.scene.start(SCENES.TITLE));

    // Settings gear beside HOME — opens the options overlay (volume etc.).
    const gear = this.add
      .text(108, 58, '⚙', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#e9d8ae',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    gear.on('pointerover', () => gear.setColor('#ffd166'));
    gear.on('pointerout', () => gear.setColor('#e9d8ae'));
    gear.on('pointerdown', () => new SettingsOverlay(this, () => undefined));

    // Compass rose fixed above the map, top-right corner of the screen.
    const cx = GAME.WIDTH - 52;
    const cy = 66;
    const rose = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.hud);
    rose.fillStyle(0xe9d8ae, 0.92);
    rose.fillCircle(cx, cy, 26);
    rose.fillStyle(0xf7ecd0, 1);
    rose.fillCircle(cx, cy, 20);
    rose.lineStyle(2, 0x8a6a35, 0.9);
    rose.strokeCircle(cx, cy, 26);
    rose.lineStyle(1.5, 0x8a6a35, 0.7);
    rose.strokeCircle(cx, cy, 20);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      rose.lineBetween(
        cx + Math.cos(a) * 20,
        cy + Math.sin(a) * 20,
        cx + Math.cos(a) * 26,
        cy + Math.sin(a) * 26,
      );
    }
    rose.fillStyle(0xb03a2e, 1);
    rose.fillTriangle(cx, cy - 16, cx - 4, cy, cx + 4, cy);
    rose.fillStyle(0x2e4a7a, 1);
    rose.fillTriangle(cx, cy + 16, cx - 4, cy, cx + 4, cy);
    this.add
      .text(cx, cy - 36, 'N', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f4e3b2',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    // Settings gear, top-right — opens the options overlay (volume etc.).
    const gear = this.add
      .text(GAME.WIDTH - 24, 34, '⚙', {
        fontFamily: GAME.FONT,
        fontSize: '30px',
        color: '#e9d8ae',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    gear.on('pointerover', () => gear.setColor('#ffd166'));
    gear.on('pointerout', () => gear.setColor('#e9d8ae'));
    gear.on('pointerdown', () => new SettingsOverlay(this, () => undefined));
  }
}
