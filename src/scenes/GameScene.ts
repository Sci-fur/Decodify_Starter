import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { environmentTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { playSfx, startMusic } from '@/core/audio';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();
  /** NPC the player is currently touching (set by the overlap each step). */
  private npcTouching: Npc | null = null;
  /** NPC whose dialogue box is open, if any. */
  private activeNpc: Npc | null = null;
  private dialogueIndex = 0;
  private dialogueBox?: Phaser.GameObjects.Container;

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    // Scene instances are reused across restarts — drop stale UI refs.
    this.dialogueBox = undefined;
    this.activeNpc = null;
    this.npcTouching = null;
    this.dialogueIndex = 0;

    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = environmentTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    this.bindAudio();

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    this.carryRiders();
    this.updateDialogue();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      this.npcTouching = object as Npc;
      if (this.activeNpc !== this.npcTouching) this.openDialogue(this.npcTouching);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    const once = (event: string, action: () => void) => {
      this.input.keyboard?.on(event, (e: KeyboardEvent) => {
        if (e?.repeat) return;
        action();
      });
    };
    once('keydown-ESC', () => this.pauseGame());
    once('keydown-P', () => {
      if (this.activeNpc) this.dialogueNext();
      else this.pauseGame();
    });
    once('keydown-A', () => {
      if (this.activeNpc) this.dialoguePrev();
    });
    once('keydown-UP', () => {
      if (this.activeNpc) this.closeDialogue();
    });
    once('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    once('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /** Browsers need a user gesture before audio plays — start music on the first one. */
  private bindAudio(): void {
    const begin = () => startMusic(this);
    this.input.keyboard?.once('keydown', begin);
    this.input.once('pointerdown', begin);
    begin();
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    playSfx(this, 'coin', { detune: Math.random() * 160 - 80 });
    this.burst(coin.x, coin.y, 0xffd166, 6);
    this.spawnScorePopup(coin.x, coin.y - 10, '+10');
  }

  /** Floating "+N" that pops, drifts up and fades — gone in ~0.8 s. */
  private spawnScorePopup(x: number, y: number, text: string): void {
    const popup = this.add
      .text(x, y, text, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#1b2430',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud + 5)
      .setScale(0.4);

    this.tweens.add({
      targets: popup,
      scale: 1.15,
      y: y - 44,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => popup.destroy(),
    });
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      playSfx(this, 'stomp');
      gameState.addScore(enemy.points);
      this.spawnScorePopup(enemy.x, enemy.y - 14, `+${enemy.points}`);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------ dialogue */

  private updateDialogue(): void {
    const touching = this.npcTouching;
    this.npcTouching = null;
    if (this.activeNpc && touching !== this.activeNpc) this.closeDialogue();
    if (this.finished || this.dying) this.closeDialogue();
  }

  private openDialogue(npc: Npc): void {
    this.closeDialogue();
    this.activeNpc = npc;
    this.dialogueIndex = 0;

    if (!this.dialogueBox) this.buildDialogueBox();
    const box = this.dialogueBox!;
    box.setVisible(true);
    this.renderDialogueLine();
    box.setY(GAME.HEIGHT + 140);
    this.tweens.add({
      targets: box,
      y: GAME.HEIGHT - 96,
      duration: 240,
      ease: 'Back.easeOut',
    });
    this.cameras.main.shake(60, 0.0015);
  }

  private closeDialogue(): void {
    this.activeNpc = null;
    if (this.dialogueBox) {
      this.dialogueBox.setVisible(false);
      this.dialogueBox.setY(GAME.HEIGHT + 140);
    }
  }

  private dialogueNext(): void {
    if (!this.activeNpc) return;
    playSfx(this, 'talk', { volume: 0.4 });
    this.dialogueIndex += 1;
    if (this.dialogueIndex >= this.activeNpc.lineCount) {
      this.closeDialogue();
      return;
    }
    this.renderDialogueLine();
  }

  private dialoguePrev(): void {
    if (!this.activeNpc) return;
    this.dialogueIndex = Math.max(0, this.dialogueIndex - 1);
    this.renderDialogueLine();
  }

  private renderDialogueLine(): void {
    const npc = this.activeNpc;
    if (!npc || !this.dialogueBox) return;
    const nameText = this.dialogueBox.getByName('d-name');
    const lineText = this.dialogueBox.getByName('d-line');
    const counter = this.dialogueBox.getByName('d-counter');
    if (!nameText || !lineText || !counter) return;
    (nameText as Phaser.GameObjects.Text).setText(npc.npcName.toUpperCase());
    (lineText as Phaser.GameObjects.Text).setText(npc.lineAt(this.dialogueIndex));
    (counter as Phaser.GameObjects.Text).setText(`${this.dialogueIndex + 1}/${npc.lineCount}`);
    // Little pop on each line change.
    this.tweens.killTweensOf(lineText);
    (lineText as Phaser.GameObjects.Text).setScale(0.85);
    this.tweens.add({ targets: lineText, scale: 1, duration: 160, ease: 'Back.easeOut' });
  }

  private buildDialogueBox(): void {
    const w = 620;
    const h = 108;
    const c = this.add.container(GAME.WIDTH / 2, GAME.HEIGHT - 96).setDepth(DEPTH.overlay - 5);

    const panel = this.add
      .rectangle(0, 0, w, h, 0x1c1710, 0.94)
      .setStrokeStyle(2, 0xd8b36a, 0.85);

    const nameText = this.add
      .text(-w / 2 + 18, -h / 2 + 18, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setName('d-name');

    const lineText = this.add
      .text(-w / 2 + 18, -h / 2 + 44, '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#f4ead2',
        wordWrap: { width: w - 220 },
      })
      .setName('d-line');

    const counter = this.add
      .text(w / 2 - 18, -h / 2 + 18, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(1, 0)
      .setName('d-counter');

    const hint = this.add
      .text(-w / 2 + 18, h / 2 - 20, 'A  prev      P  next      ↑  skip', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      });

    // On-screen buttons mirroring the keys.
    const mkBtn = (bx: number, label: string, onClick: () => void) => {
      const btn = this.add
        .rectangle(bx, h / 2 - 34, 96, 30, 0x2b3442)
        .setStrokeStyle(1, 0x9fb4cc, 0.5)
        .setInteractive({ useHandCursor: true });
      const txt = this.add
        .text(bx, h / 2 - 34, label, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        })
        .setOrigin(0.5);
      btn.on('pointerdown', onClick);
      return [btn, txt];
    };

    c.add([
      panel,
      nameText,
      lineText,
      counter,
      hint,
      ...mkBtn(w / 2 - 160, '«  PREV', () => this.dialoguePrev()),
      ...mkBtn(w / 2 - 52, 'NEXT  »', () => this.dialogueNext()),
      ...mkBtn(w / 2 + 60, 'SKIP  ↑', () => this.closeDialogue()),
    ]);
    c.setVisible(false);
    this.add.existing(c);
    this.dialogueBox = c;
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });
    playSfx(this, 'win');

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  /** Public particle burst for entities that live outside the scene (machines). */
  burstPublic(x: number, y: number, tint: number, quantity: number): void {
    this.burst(x, y, tint, quantity);
  }

  /** Floating "+N" feedback text, world-space. */
  scorePopup(x: number, y: number, text: string): void {
    const popup = this.add
      .text(x, y, text, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#1b2430',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud + 5)
      .setScale(0.4);
    this.tweens.add({
      targets: popup,
      scale: 1.15,
      y: y - 40,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => popup.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
