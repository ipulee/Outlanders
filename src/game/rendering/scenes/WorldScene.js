import Phaser from 'phaser';

export class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'WorldScene' });
    this._runtime = null;
    this._chunkRenderer = null;
    this._entityRenderer = null;
    this._occlusionSystem = null;
  }

  init() {
    this._runtime = this.game.registry.get('outlandRuntime');
  }

  create() {
    const {
      gameState,
      eventBus,
      worldChunkSystem,
      ChunkRenderer,
      EntityRenderer,
      OcclusionSystem,
    } = this._runtime;

    this._chunkRenderer = new ChunkRenderer(this);
    this._entityRenderer = new EntityRenderer(this);
    this._occlusionSystem = new OcclusionSystem();

    worldChunkSystem.syncActiveWindow(true);
    this._chunkRenderer.loadInitialChunks(gameState.world.activeChunks);

    const cam = this.cameras.main;
    cam.setBounds(
      0,
      0,
      gameState.world.chunkSizePx * 5,
      gameState.world.chunkSizePx * 5
    );
    cam.centerOn(gameState.player.x, gameState.player.y);
    cam.setRoundPixels(true);

    this._unsubChunks = eventBus.on('CHUNKS_UPDATED', (diff) => {
      this._chunkRenderer.applyChunkDiff(diff);
    });

    this._unsubAction = eventBus.on('PLAYER_ACTION_TRIGGERED', (payload) => {
      this._entityRenderer.triggerActionVisual(payload);
    });

    this._unsubTeleport = eventBus.on('PLAYER_TELEPORTED', (pos) => {
      this.cameras.main.centerOn(pos.x, pos.y);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this._unsubChunks) this._unsubChunks();
      if (this._unsubAction) this._unsubAction();
      if (this._unsubTeleport) this._unsubTeleport();
    });
  }

  update(_time, delta) {
    const {
      gameState,
      simulationClock,
      movementSystem,
      uiManager,
    } = this._runtime;

    simulationClock.advance(delta, (dtSec) => {
      movementSystem.update(dtSec);
    });

    const p = gameState.player;
    const cam = this.cameras.main;
    const lerp = 0.18;
    cam.scrollX += (p.x - cam.width * 0.5 - cam.scrollX) * lerp;
    cam.scrollY += (p.y - cam.height * 0.5 - cam.scrollY) * lerp;

    this._entityRenderer.sync(p, delta);
    this._chunkRenderer.cullToCamera(cam);
    this._occlusionSystem.update(p, this._chunkRenderer.activePropSprites);

    uiManager.flushDirty(gameState);
  }
}
