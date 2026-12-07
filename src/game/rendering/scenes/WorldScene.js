import Phaser from 'phaser';

export class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'WorldScene' });
    this._runtime = null;
    this._chunkRenderer = null;
    this._entityRenderer = null;
    this._enemyRenderer = null;
    this._baseRenderer = null;
    this._buildPreviewRenderer = null;
    this._occlusionSystem = null;
    this._fxRenderer = null;
    this._combinedOccluders = [];
  }

  init() {
    this._runtime = this.game.registry.get('outlandRuntime');
  }

  create() {
    const {
      gameState,
      eventBus,
      worldChunkSystem,
      enemyAISystem,
      baseBuildingSystem,
      ChunkRenderer,
      EntityRenderer,
      EnemyRenderer,
      BaseRenderer,
      BuildPreviewRenderer,
      OcclusionSystem,
      FeedbackFXRenderer,
    } = this._runtime;

    this._chunkRenderer = new ChunkRenderer(this);
    this._entityRenderer = new EntityRenderer(this);
    this._enemyRenderer = new EnemyRenderer(this);
    this._baseRenderer = new BaseRenderer(this);
    this._buildPreviewRenderer = new BuildPreviewRenderer(this);
    this._occlusionSystem = new OcclusionSystem();
    this._fxRenderer = new FeedbackFXRenderer(this);

    worldChunkSystem.syncActiveWindow(true);
    this._chunkRenderer.loadInitialChunks(gameState.world.activeChunks);
    enemyAISystem.syncInitialChunks(gameState.world.activeChunks);
    baseBuildingSystem.syncStructuresToSpatialGrid();
    this._baseRenderer.sync(gameState.base.structures);

    const cam = this.cameras.main;
    cam.setBounds(
      0,
      0,
      gameState.world.chunkSizePx * 5,
      gameState.world.chunkSizePx * 5
    );
    cam.centerOn(gameState.player.x, gameState.player.y);
    cam.setRoundPixels(true);

    this._unsubs = [
      eventBus.on('CHUNKS_UPDATED', (diff) => {
        this._chunkRenderer.applyChunkDiff(diff);
      }),
      eventBus.on('PLAYER_ACTION_TRIGGERED', (payload) => {
        this._entityRenderer.triggerActionVisual(payload);
      }),
      eventBus.on('PLAYER_TELEPORTED', (pos) => {
        this.cameras.main.centerOn(pos.x, pos.y);
      }),
      eventBus.on('NODE_HIT', (payload) => {
        this._chunkRenderer.shakeProp(payload.propId);
        this._fxRenderer.spawnHitParticles(payload.x, payload.y, payload.actionType);
        if (payload.maxHp > 1) {
          this._fxRenderer.spawnFloatingText(payload.x, payload.y - 36, `-${payload.damage}`, '#fde68a');
        }
      }),
      eventBus.on('NODE_DEPLETED', (payload) => {
        this._chunkRenderer.removeDepletedProp(payload.chunkKey, payload.propId);
        if (payload.gained && payload.gained.length > 0) {
          const summary = payload.gained
            .map((g) => `+${g.quantity} ${g.nameId}`)
            .join(', ');
          this._fxRenderer.spawnFloatingText(payload.x, payload.y - 44, summary, '#86efac');
        }
      }),
      eventBus.on('NODES_RESPAWNED', (list) => {
        this._chunkRenderer.addRespawnedProps(list);
      }),
      eventBus.on('ENEMY_HIT', (payload) => {
        const label = payload.isCrit
          ? `KRITIS -${payload.damage}!`
          : payload.isBleed
          ? `Darah -${payload.damage}`
          : `-${payload.damage}`;
        const color = payload.isCrit ? '#fbbf24' : payload.isBleed ? '#fb7185' : '#fef3c7';
        this._fxRenderer.spawnFloatingText(payload.x, payload.y - 40, label, color);
      }),
      eventBus.on('ENEMY_KILLED', (payload) => {
        const lootStr =
          payload.gained && payload.gained.length > 0
            ? payload.gained.map((g) => `+${g.quantity} ${g.nameId}`).join(', ')
            : `+${payload.xpReward} XP`;
        this._fxRenderer.spawnFloatingText(payload.x, payload.y - 50, lootStr, '#86efac');
      }),
      eventBus.on('PLAYER_DAMAGED', (payload) => {
        this._fxRenderer.spawnFloatingText(payload.x, payload.y - 42, `-${payload.damage}`, '#f87171');
      }),
      eventBus.on('PLAYER_DODGE_EVADED', (payload) => {
        this._fxRenderer.spawnFloatingText(payload.x, payload.y - 44, 'Hindar!', '#93c5fd');
      }),
      eventBus.on('PLAYER_LEVEL_UP', (payload) => {
        this._fxRenderer.spawnFloatingText(
          payload.x,
          payload.y - 56,
          `Naik Level! Lv.${payload.level}`,
          '#fde047'
        );
      }),
      eventBus.on('STRUCTURE_PLACED', ({ structure, def }) => {
        this._baseRenderer.sync(gameState.base.structures);
        this._fxRenderer.spawnFloatingText(structure.x, structure.y - 36, `+ ${def.nameId}`, '#86efac');
      }),
      eventBus.on('STRUCTURE_UPDATED', () => {
        this._baseRenderer.sync(gameState.base.structures);
      }),
      eventBus.on('STRUCTURE_REMOVED', () => {
        this._baseRenderer.sync(gameState.base.structures);
      }),
    ];

    this._onCanvasPointerDown = (pointer) => {
      if (!gameState.base.buildMode.active) return;
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const { tileX, tileY } = baseBuildingSystem.worldToTile(worldPt.x, worldPt.y);
      baseBuildingSystem.updateBuildCursor(tileX, tileY);
    };
    this.input.on('pointerdown', this._onCanvasPointerDown);

    this._respawnCheckAccumMs = 0;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', this._onCanvasPointerDown);
      for (let i = 0; i < this._unsubs.length; i += 1) {
        this._unsubs[i]();
      }
    });
  }

  update(_time, delta) {
    const {
      gameState,
      simulationClock,
      movementSystem,
      enemyAISystem,
      progressionSystem,
      baseBuildingSystem,
      worldChunkSystem,
      uiManager,
    } = this._runtime;

    simulationClock.advance(delta, (dtSec) => {
      const nowMs = Date.now();
      const prevX = gameState.player.x;
      const prevY = gameState.player.y;
      const prevFacing = gameState.player.facing;
      movementSystem.update(dtSec, nowMs);
      enemyAISystem.update(dtSec, nowMs);
      progressionSystem.updateWellFed(dtSec * 1000, nowMs);

      if (
        gameState.base.buildMode.active &&
        (gameState.player.x !== prevX ||
          gameState.player.y !== prevY ||
          gameState.player.facing !== prevFacing)
      ) {
        baseBuildingSystem.updateBuildCursor();
      }
    });

    this._respawnCheckAccumMs += delta;
    if (this._respawnCheckAccumMs >= 3000) {
      this._respawnCheckAccumMs = 0;
      const nowMs = Date.now();
      worldChunkSystem.processRespawns(nowMs);
      enemyAISystem.processEnemyRespawns(nowMs);
    }

    const p = gameState.player;
    const cam = this.cameras.main;
    const lerp = 0.18;
    cam.scrollX += (p.x - cam.width * 0.5 - cam.scrollX) * lerp;
    cam.scrollY += (p.y - cam.height * 0.5 - cam.scrollY) * lerp;

    this._entityRenderer.sync(p, delta);
    this._enemyRenderer.sync(gameState.world.activeEnemies, delta);
    this._enemyRenderer.cullToCamera(cam);
    this._buildPreviewRenderer.sync(gameState.base.buildMode);
    this._chunkRenderer.updateEffects(delta);
    this._chunkRenderer.cullToCamera(cam);
    this._baseRenderer.cullToCamera(cam);

    this._combinedOccluders.length = 0;
    for (let i = 0; i < this._chunkRenderer.activePropSprites.length; i += 1) {
      this._combinedOccluders.push(this._chunkRenderer.activePropSprites[i]);
    }
    for (let i = 0; i < this._baseRenderer.tallOccluders.length; i += 1) {
      this._combinedOccluders.push(this._baseRenderer.tallOccluders[i]);
    }
    this._occlusionSystem.update(p, this._combinedOccluders);
    this._fxRenderer.update(delta);

    uiManager.flushDirty(gameState);
  }
}
