import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { PLAYER_SPEC } from '@/content/player';
import { TEX } from '@/core/textures';
import { WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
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
const MAP_W = 1560;
const BAND_H = 540;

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

  private buildEntries(): void {
    let index = 0;
    WORLDS.forEach((world, worldIndex) => {
      const bandTop = 150 + worldIndex * BAND_H;
      const n = world.levels.length;
      world.levels.forEach((level, i) => {
        // Winding path across the band: alternating heights, jittered.
        const t = n === 1 ? 0.5 : i / (n - 1);
        const x = 260 + t * (MAP_W - 520) + Math.sin(i * 1.7 + worldIndex) * 40;
        const y = bandTop + 170 + Math.sin(i * 2.1 + worldIndex * 0.8) * 90;
        this.entries.push({ level, world, worldIndex, x, y, index: index++ });
      });
    });
  }

  private drawMap(): void {
    const g = this.add.graphics();
    const mapH = 150 + WORLDS.length * BAND_H + 120;

    // Map parchment.
    g.fillStyle(0x2c2418, 1);
    g.fillRect(0, 0, MAP_W, mapH);
    g.lineStyle(6, 0x8a6a35, 0.9);
    g.strokeRect(3, 3, MAP_W - 6, mapH - 6);

    // Territory zones + banners.
    WORLDS.forEach((world, wi) => {
      const top = 150 + wi * BAND_H - 40;
      const color = ZONE_COLORS[wi % ZONE_COLORS.length];
      g.fillStyle(color, 0.16);
      g.fillRoundedRect(40, top, MAP_W - 80, BAND_H - 60, 24);
      g.fillStyle(color, 0.28);
      g.fillRoundedRect(40, top, MAP_W - 80, 46, { tl: 24, tr: 24, bl: 0, br: 0 });

      this.mapRoot.add(
        this.add
          .text(80, top + 24, world.name.toUpperCase(), {
            fontFamily: GAME.FONT,
            fontSize: '26px',
            fontStyle: 'bold',
            color: '#f4e3b2',
          })
          .setOrigin(0, 0.5),
      );
    });

    // Winding dotted path through every landmark, in journey order.
    g.lineStyle(0, 0, 0);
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

    // Whole-band fog for territories with nothing unlocked yet.
    WORLDS.forEach((world, wi) => {
      const anyUnlocked = world.levels.some((l) => save.isUnlocked(l.id));
      if (anyUnlocked) return;
      const top = 150 + wi * BAND_H - 40;
      g.fillStyle(0x9aa8c0, 0.35);
      g.fillRoundedRect(40, top, MAP_W - 80, BAND_H - 60, 24);
      this.mapRoot.add(
        this.add
          .text(MAP_W / 2, top + (BAND_H - 60) / 2, 'Unexplored territory', {
            fontFamily: GAME.FONT,
            fontSize: '30px',
            fontStyle: 'bold',
            color: '#c9d6e8',
          })
          .setOrigin(0.5),
      );
    });

    this.entries.forEach((entry) => this.mapRoot.add(this.buildLandmark(entry)));
    this.mapRoot.add(g);
    this.drawAvatar();
  }

  /** A small landmark "diorama" for one level. */
  private buildLandmark(entry: MapEntry): Phaser.GameObjects.Container {
    const { level, x, y } = entry;
    const unlocked = save.isUnlocked(level.id);
    const c = this.add.container(x, y);

    const gg = this.add.graphics();
    const body = unlocked ? 0xd8b36a : 0x6b7280;
    const dark = unlocked ? 0x8a6a35 : 0x4b5563;

    // Ground shadow.
    gg.fillStyle(0x000000, 0.28);
    gg.fillEllipse(0, 30, 74, 16);

    // Diorama base.
    gg.fillStyle(body, 1);
    gg.fillRoundedRect(-26, 8, 52, 22, 6);
    gg.lineStyle(2, dark, 1);
    gg.strokeRoundedRect(-26, 8, 52, 22, 6);

    // Variant silhouette by level order.
    const variant = entry.index % 3;
    if (variant === 0) {
      // Cabin
      gg.fillStyle(unlocked ? 0xa06a3c : 0x555b66, 1);
      gg.fillRect(-14, -14, 28, 22);
      gg.fillStyle(unlocked ? 0x7c4a26 : 0x3f4652, 1);
      gg.fillTriangle(-20, -14, 20, -14, 0, -32);
      gg.fillStyle(unlocked ? 0x5aa9f2 : 0x3a4150, 1);
      gg.fillRect(-5, -2, 10, 10);
    } else if (variant === 1) {
      // Mountain peak
      gg.fillStyle(unlocked ? 0x7d8aa0 : 0x4b5563, 1);
      gg.fillTriangle(-24, 8, 24, 8, 0, -34);
      gg.fillStyle(unlocked ? 0xf4f8ff : 0x9aa4b5, 1);
      gg.fillTriangle(-9, -20, 0, -34, 9, -20);
    } else {
      // Tower / keep
      gg.fillStyle(unlocked ? 0x9a8ab8 : 0x555b66, 1);
      gg.fillRect(-12, -26, 24, 34);
      gg.fillTriangle(-16, -26, 16, -26, 0, -44);
      gg.fillStyle(unlocked ? 0xffd166 : 0x6b7280, 1);
      gg.fillRect(-12, -14, 5, 7);
      gg.fillRect(7, -14, 5, 7);
    }

    // Name under the landmark.
    const name = this.add
      .text(0, 48, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: unlocked ? '#f4e3b2' : '#8b93a3',
      })
      .setOrigin(0.5, 0);

    // Stars for bests.
    const stars = this.starCount(level);
    const starText = this.add
      .text(0, 66, stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '—', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: stars === 3 ? '#ffd166' : stars > 0 ? '#e8c56a' : '#5a6472',
      })
      .setOrigin(0.5, 0);

    c.add([gg, name, starText]);

    // Fog over locked landmarks.
    if (!unlocked) {
      const fog = this.add.graphics();
      fog.fillStyle(0xb9c6dd, 0.5);
      fog.fillEllipse(0, 6, 96, 66);
      fog.fillStyle(0xd5deea, 0.35);
      fog.fillEllipse(-18, -8, 40, 22);
      fog.fillEllipse(20, 14, 34, 18);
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
    const avatar = this.add
      .sprite(e.x, e.y - 58, PLAYER_SPEC.texture, 0)
      .setScale(1.6)
      .setDepth(DEPTH.player);
    avatar.play('player-idle');
    this.mapRoot.add(avatar);
    const tag = this.add
      .text(e.x, e.y - 84, 'YOU', {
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
    let bestDist = 52;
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
    const y = this.mapRoot.y + (e.y - 78) * this.mapRoot.scaleY;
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
    const mapH = 150 + WORLDS.length * BAND_H + 120;
    const scale = Phaser.Math.Clamp(
      Math.min(GAME.WIDTH / MAP_W, GAME.HEIGHT / mapH) * 0.96,
      0.4,
      1.4,
    );
    this.mapRoot.setScale(scale);
    // Centre on the first entry so the journey start is in view.
    const first = this.entries[0];
    if (first) {
      this.mapRoot.x = GAME.WIDTH / 2 - first.x * scale;
      this.mapRoot.y = GAME.HEIGHT / 2 - first.y * scale;
    }
  }

  private drawJournalBar(): void {
    const g = this.add.graphics().setScrollFactor(0).setDepth(DEPTH.hud);
    g.fillStyle(0x0b1220, 0.72);
    g.fillRect(0, GAME.HEIGHT - 46, GAME.WIDTH, 46);
    g.lineStyle(1, 0xd8b36a, 0.35);
    g.lineBetween(0, GAME.HEIGHT - 46, GAME.WIDTH, GAME.HEIGHT - 46);

    this.add
      .text(16, GAME.HEIGHT - 23, 'Drag to pan   ·   Scroll to zoom   ·   Click a landmark', {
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
  }
}
