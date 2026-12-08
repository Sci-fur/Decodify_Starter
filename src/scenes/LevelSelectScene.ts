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

const ZONE_COLORS = [0x3f6b35, 0x4a3a6b, 0x6b4a2f, 0x2f4a6b];
const SEA_W = 1040;
const ISLAND_W = 920;
const ISLAND_H = 430;
const ISLAND_GAP = 150;
const MAP_TOP = 80;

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
  private dragging = false;
  private dragStart = { x: 0, y: 0, mx: 0, my: 0 };
  private card?: Phaser.GameObjects.Container;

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
        this.select(index);
        this.startSelected();
      }
    });
  }

  /* ------------------------------------------------------------ layout */

  private mapHeight(): number {
    return MAP_TOP * 2 + WORLDS.length * ISLAND_H + (WORLDS.length - 1) * ISLAND_GAP;
  }

  private islandCenter(worldIndex: number): { x: number; y: number } {
    return {
      x: SEA_W / 2,
      y: MAP_TOP + ISLAND_H / 2 + worldIndex * (ISLAND_H + ISLAND_GAP),
    };
  }

  private buildEntries(): void {
    let index = 0;
    WORLDS.forEach((world, worldIndex) => {
      const c = this.islandCenter(worldIndex);
      const n = world.levels.length;
      world.levels.forEach((level, i) => {
        // Winding path across the island: alternating heights, jittered.
        const t = n === 1 ? 0.5 : i / (n - 1);
        const lx = -ISLAND_W / 2 + 120 + t * (ISLAND_W - 240) + Math.sin(i * 1.7 + worldIndex) * 36;
        const ly = Math.sin(i * 2.1 + worldIndex * 0.8) * 78;
        this.entries.push({ level, world, worldIndex, x: c.x + lx, y: c.y + ly, index: index++ });
      });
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
    const mapH = this.mapHeight();
    // Text can't live inside Graphics — staged here, added after `g`.
    const overlayTexts: Phaser.GameObjects.Text[] = [];

    // Sea — one continuous chart sheet.
    g.fillStyle(0x14324e, 1);
    g.fillRect(0, 0, SEA_W, mapH);
    g.fillStyle(0x1a4066, 0.5);
    g.fillRect(0, 0, SEA_W, mapH / 2);
    for (let i = 0; i < 48; i++) {
      g.fillStyle(0x9fd0e8, 0.16);
      g.fillCircle((i * 173 + 40) % SEA_W, (i * 97 + 25) % mapH, 2.5);
    }
    // Darker vignette so the sheet edge reads as a map border.
    g.lineStyle(12, 0x0b1d33, 0.5);
    g.strokeRect(6, 6, SEA_W - 12, mapH - 12);

    // Compass rose in the top-right corner of the sea.
    this.drawCompass(g, SEA_W - 92, MAP_TOP + 62, overlayTexts);

    // One island per world: sand rim, grass top, meadow tint, decor.
    WORLDS.forEach((world, wi) => {
      const c = this.islandCenter(wi);
      const color = ZONE_COLORS[wi % ZONE_COLORS.length];
      const seed = wi * 7.3 + 1.7;

      g.fillStyle(0xe3c286, 1);
      g.fillPoints(this.blobPoints(c.x, c.y, ISLAND_W / 2 + 24, ISLAND_H / 2 + 24, seed), true);
      g.fillStyle(color, 1);
      g.fillPoints(this.blobPoints(c.x, c.y, ISLAND_W / 2, ISLAND_H / 2, seed), true);
      g.fillStyle(0xffffff, 0.07);
      g.fillPoints(
        this.blobPoints(c.x - 60, c.y - 40, ISLAND_W / 2 - 170, ISLAND_H / 2 - 130, seed * 0.5),
        true,
      );

      // Interior details: mountain peaks up top, a lake low on the shore.
      const peak = (px: number, py: number, s: number) => {
        g.fillStyle(0x7d8aa0, 1);
        g.fillTriangle(px - s, py, px + s, py, px, py - s * 1.5);
        g.fillStyle(0xf4f8ff, 1);
        g.fillTriangle(px - s * 0.35, py - s * 0.95, px, py - s * 1.5, px + s * 0.35, py - s * 0.95);
      };
      peak(c.x - ISLAND_W * 0.32, c.y - ISLAND_H / 2 + 120, 34);
      peak(c.x - ISLAND_W * 0.18, c.y - ISLAND_H / 2 + 132, 26);
      peak(c.x + ISLAND_W * 0.34, c.y - ISLAND_H / 2 + 128, 30);

      g.fillStyle(0x3f7fbf, 0.9);
      g.fillEllipse(c.x + ISLAND_W * 0.22, c.y + ISLAND_H / 2 - 78, 150, 52);
      g.fillStyle(0x9fd0e8, 0.5);
      g.fillEllipse(c.x + ISLAND_W * 0.22 - 20, c.y + ISLAND_H / 2 - 92, 70, 18);

      // Dotted coastline.
      const shore = this.blobPoints(c.x, c.y, ISLAND_W / 2 + 12, ISLAND_H / 2 + 12, seed);
      g.lineStyle(2, 0xb98d4f, 0.5);
      g.strokePoints(shore, true);

      // Trees and rocks, kept clear of pins and the banner.
      for (let k = 0; k < 16; k++) {
        const a = k * 2.399 + wi * 1.3;
        const rr = 0.42 + ((k * 37 + wi * 11) % 10) / 16;
        const px = c.x + Math.cos(a) * (ISLAND_W / 2 - 70) * rr;
        const py = c.y + Math.sin(a) * (ISLAND_H / 2 - 60) * rr;
        if (py < c.y - ISLAND_H / 2 + 90) continue;
        if (this.entries.some((e) => e.worldIndex === wi && Math.hypot(e.x - px, e.y - py) < 110))
          continue;
        if (k % 3 === 0) {
          g.fillStyle(0x8d939e, 1);
          g.fillEllipse(px, py, 14, 8);
        } else {
          g.fillStyle(0x6b4a2f, 1);
          g.fillRect(px - 2, py - 4, 4, 9);
          g.fillStyle(0x2f6b33, 1);
          g.fillCircle(px, py - 11, 9);
          g.fillCircle(px - 6, py - 7, 6.5);
          g.fillCircle(px + 6, py - 7, 6.5);
        }
      }

      // World banner near the top of the island.
      overlayTexts.push(
        this.add
          .text(c.x, c.y - ISLAND_H / 2 + 26, world.name.toUpperCase(), {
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

    // Winding dotted path through every pin, in journey order.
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
      }
    }

    // Fog over islands whose levels are all still locked.
    WORLDS.forEach((world, wi) => {
      const anyUnlocked = world.levels.some((l) => save.isUnlocked(l.id));
      if (anyUnlocked) return;
      const c = this.islandCenter(wi);
      g.fillStyle(0x9aa8c0, 0.35);
      g.fillPoints(this.blobPoints(c.x, c.y, ISLAND_W / 2, ISLAND_H / 2, wi * 7.3 + 1.7), true);
      overlayTexts.push(
        this.add
          .text(c.x, c.y, 'Unexplored territory', {
            fontFamily: GAME.FONT,
            fontSize: '26px',
            fontStyle: 'bold',
            color: '#c9d6e8',
            stroke: '#141021',
            strokeThickness: 4,
          })
          .setOrigin(0.5),
      );
    });

    // Background must sit UNDER the landmarks — adding g last once painted
    // the opaque parchment over every pin and hid all names.
    this.mapRoot.add(g);
    overlayTexts.forEach((t) => this.mapRoot.add(t));
    this.entries.forEach((entry) => this.mapRoot.add(this.buildLandmark(entry)));
  }

  /** Decorative compass rose for the sea chart. */
  private drawCompass(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    overlayTexts: Phaser.GameObjects.Text[],
  ): void {
    g.fillStyle(0xe9d8ae, 0.92);
    g.fillCircle(x, y, 30);
    g.fillStyle(0xf7ecd0, 1);
    g.fillCircle(x, y, 23);
    g.lineStyle(2, 0x8a6a35, 0.9);
    g.strokeCircle(x, y, 30);
    g.lineStyle(1.5, 0x8a6a35, 0.7);
    g.strokeCircle(x, y, 23);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.lineBetween(
        x + Math.cos(a) * 23,
        y + Math.sin(a) * 23,
        x + Math.cos(a) * 30,
        y + Math.sin(a) * 30,
      );
    }
    g.fillStyle(0xb03a2e, 1);
    g.fillTriangle(x, y - 19, x - 5, y, x + 5, y);
    g.fillStyle(0x2e4a7a, 1);
    g.fillTriangle(x, y + 19, x - 5, y, x + 5, y);
    overlayTexts.push(
      this.add
        .text(x, y - 44, 'N', {
          fontFamily: GAME.FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f4e3b2',
        })
        .setOrigin(0.5),
    );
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

    if (best >= 0) {
      this.select(best);
      this.openCard(this.entries[best]);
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
    const base = this.selected < 0 ? 0 : this.selected;
    this.select((base + delta + this.entries.length) % this.entries.length);
  }

  private drawSelectionMarker(): void {
    const g = this.selectionMarker;
    g.clear();
    if (this.selected < 0) return;
    const e = this.entries[this.selected];
    const x = this.mapRoot.x + e.x * this.mapRoot.scaleX;
    const y = this.mapRoot.y + (e.y - 42) * this.mapRoot.scaleY;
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

    c.add([dim, panel, title, sub, starLine, bestLine, playBtn, closeTxt]);
    this.add.existing(c);
    this.card = c;
  }

  private closeCard(): void {
    this.card?.destroy();
    this.card = undefined;
  }

  /* ------------------------------------------------------------- chrome */

  private fitView(): void {
    const mapH = this.mapHeight();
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
