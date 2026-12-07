import Phaser from 'phaser';
import { getResourceNodeDef } from '../../data/entities.js';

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
    this._tapQueryBuffer = [];
    this._tapCandidate = null;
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
        gameState.player.prevX = pos.x;
        gameState.player.prevY = pos.y;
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
      eventBus.on('NODE_SECONDARY_GATHERED', (payload) => {
        this._chunkRenderer.shakeProp(payload.propId);
        this._chunkRenderer.refreshPropVisual(payload.propId, payload);
        this._fxRenderer.spawnHitParticles(payload.x, payload.y, 'gather');
        if (payload.gained && payload.gained.length > 0) {
          const summary = payload.gained
            .map((g) => `+${g.quantity} ${g.nameId}`)
            .join(', ');
          this._fxRenderer.spawnFloatingText(payload.x, payload.y - 44, summary, '#86efac');
        }
      }),
      eventBus.on('NODE_VISUAL_UPDATED', (payload) => {
        this._chunkRenderer.refreshPropVisual(payload.propId, payload);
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
      eventBus.on('PROJECTILE_FIRED', (payload) => {
        this._fxRenderer.spawnProjectileTrail(
          payload.fromX,
          payload.fromY,
          payload.toX,
          payload.toY
        );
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
      const startedOnUi = Boolean(pointer.event?.target?.closest?.('#ui-overlay'));
      if (gameState.base.buildMode.active) {
        if (startedOnUi || this._runtime.uiManager.isAnyModalOpen()) return;
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const { tileX, tileY } = baseBuildingSystem.worldToTile(worldPt.x, worldPt.y);
        baseBuildingSystem.updateBuildCursor(tileX, tileY);
        return;
      }

      this._tapCandidate = {
        pointerId: pointer.id,
        screenX: pointer.x,
        screenY: pointer.y,
        startedOnUi,
      };
    };

    this._onCanvasPointerUp = (pointer) => {
      const cand = this._tapCandidate;
      if (!cand || cand.pointerId !== pointer.id) return;
      this._tapCandidate = null;

      if (gameState.base.buildMode.active) return;
      if (cand.startedOnUi || Boolean(pointer.event?.target?.closest?.('#ui-overlay'))) return;
      if (this._runtime.uiManager.isAnyModalOpen()) return;

      const dragDist = Math.hypot(pointer.x - cand.screenX, pointer.y - cand.screenY);
      if (dragDist >= 12) return;

      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      this._handleWorldTap(worldPt.x, worldPt.y);
    };

    this.input.on('pointerdown', this._onCanvasPointerDown);
    this.input.on('pointerup', this._onCanvasPointerUp);

    this._respawnCheckAccumMs = 0;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', this._onCanvasPointerDown);
      this.input.off('pointerup', this._onCanvasPointerUp);
      for (let i = 0; i < this._unsubs.length; i += 1) {
        this._unsubs[i]();
      }
    });
  }

  _handleWorldTap(worldX, worldY) {
    const {
      gameState,
      spatialGrid,
      gatheringSystem,
      movementSystem,
      executeStructureInteraction,
      executeNodeInteraction,
    } = this._runtime;
    const p = gameState.player;
    const tapRadius = 38;

    // 1. Priority: Active Enemy
    let bestEnemy = null;
    let bestEnemyDist = tapRadius;
    if (gameState.world.activeEnemies && gameState.world.activeEnemies.size > 0) {
      for (const enemy of gameState.world.activeEnemies.values()) {
        if (enemy.hp <= 0) continue;
        const d = Math.min(
          Math.hypot(worldX - enemy.x, worldY - enemy.y),
          Math.hypot(worldX - enemy.x, worldY - (enemy.y - 16))
        );
        if (d <= bestEnemyDist) {
          bestEnemyDist = d;
          bestEnemy = enemy;
        }
      }
    }

    if (bestEnemy) {
      p.lockedTargetEnemyId = bestEnemy.id;
      gameState.uiFlags.floatingNodeMenu = null;
      movementSystem.cancelAutoApproach();
      gameState.uiFlags.hudDirty = true;
      return;
    }

    // 2. Priority: Interactive Base Structures & Resource Nodes via SpatialGrid
    spatialGrid.queryRadius(worldX, worldY, 56, this._tapQueryBuffer);

    let bestStruct = null;
    let bestStructDist = tapRadius;
    let bestNode = null;
    let bestNodeDist = tapRadius;

    for (let i = 0; i < this._tapQueryBuffer.length; i += 1) {
      const item = this._tapQueryBuffer[i];
      const isStruct =
        item.kind === 'base_structure'
          ? item.category === 'door' || item.category === 'storage' || item.category === 'station'
          : item.kind === 'camp_hearth' || item.kind === 'camp_workbench';

      if (isStruct) {
        const d = Math.min(
          Math.hypot(worldX - item.x, worldY - item.y),
          Math.hypot(worldX - item.x, worldY - (item.y - 12))
        );
        if (d <= bestStructDist) {
          bestStructDist = d;
          bestStruct = item;
        }
        continue;
      }

      if (item.actionType) {
        const d = item.isTallOccluder
          ? Math.min(
              Math.hypot(worldX - item.x, worldY - item.y),
              Math.hypot(worldX - item.x, worldY - (item.y - 28))
            )
          : Math.hypot(worldX - item.x, worldY - item.y);
        if (d <= bestNodeDist) {
          bestNodeDist = d;
          bestNode = item;
        }
      }
    }

    if (bestStruct) {
      gameState.uiFlags.floatingNodeMenu = null;
      gameState.uiFlags.hudDirty = true;
      const playerDist = Math.hypot(bestStruct.x - p.x, bestStruct.y - p.y);
      if (playerDist <= 85) {
        movementSystem.cancelAutoApproach();
        executeStructureInteraction(bestStruct);
      } else {
        movementSystem.setAutoApproachTarget({
          kind: 'structure',
          id: bestStruct.id,
          structureId: bestStruct.structureId || bestStruct.id,
          category: bestStruct.category || 'station',
          stationType: bestStruct.stationType || null,
          x: bestStruct.x,
          y: bestStruct.y,
          reachPx: 74,
        });
      }
      return;
    }

    if (bestNode) {
      const chunk = gameState.world.activeChunks.get(bestNode.chunkKey);
      const node = chunk?.props?.find((pr) => pr.id === bestNode.id);
      if (node) {
        const def = getResourceNodeDef(node.kind);
        const actions = gatheringSystem.getAvailableActionsForNode(node);
        const playerDist = Math.hypot(node.x - p.x, node.y - p.y);
        if (playerDist <= 85) {
          movementSystem.cancelAutoApproach();
          if (def?.gatherActions?.length > 1 && actions.length > 0) {
            gameState.uiFlags.floatingNodeMenu = {
              propId: node.id,
              chunkKey: bestNode.chunkKey,
              kind: node.kind,
              title: def.nameId,
              x: node.x,
              y: node.y,
              actions,
            };
            gameState.uiFlags.hudDirty = true;
          } else {
            gameState.uiFlags.floatingNodeMenu = null;
            gameState.uiFlags.hudDirty = true;
            executeNodeInteraction(node, bestNode.chunkKey, null);
          }
        } else {
          gameState.uiFlags.floatingNodeMenu = null;
          gameState.uiFlags.hudDirty = true;
          movementSystem.setAutoApproachTarget({
            kind: 'node',
            id: node.id,
            chunkKey: bestNode.chunkKey,
            nodeKind: node.kind,
            x: node.x,
            y: node.y,
            reachPx: 72,
            openMenu: true,
          });
        }
        return;
      }
    }

    // 4. Empty ground tap: clear target lock, floating menu, and auto-approach
    if (p.lockedTargetEnemyId || gameState.uiFlags.floatingNodeMenu || p.autoApproachTarget) {
      p.lockedTargetEnemyId = null;
      gameState.uiFlags.floatingNodeMenu = null;
      movementSystem.cancelAutoApproach();
      gameState.uiFlags.hudDirty = true;
    }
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
      gameState.player.prevX = prevX;
      gameState.player.prevY = prevY;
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

    const alpha = simulationClock.getAlpha();
    const p = gameState.player;
    const prevX = typeof p.prevX === 'number' ? p.prevX : p.x;
    const prevY = typeof p.prevY === 'number' ? p.prevY : p.y;
    const renderX = prevX + (p.x - prevX) * alpha;
    const renderY = prevY + (p.y - prevY) * alpha;

    const cam = this.cameras.main;
    const clampedDelta = delta > 50 ? 50 : delta;
    const camLerp = 1 - Math.pow(1 - 0.2, clampedDelta / 16.6667);
    cam.scrollX += (renderX - cam.width * 0.5 - cam.scrollX) * camLerp;
    cam.scrollY += (renderY - cam.height * 0.5 - cam.scrollY) * camLerp;

    this._entityRenderer.sync(p, delta, renderX, renderY);
    this._enemyRenderer.sync(gameState.world.activeEnemies, delta, p.lockedTargetEnemyId);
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
    this._occlusionSystem.update(p, this._combinedOccluders, renderX, renderY);
    this._fxRenderer.update(delta);

    uiManager.flushDirty(gameState);

    if (gameState.uiFlags.floatingNodeMenu) {
      const menu = gameState.uiFlags.floatingNodeMenu;
      const screenX = (menu.x - cam.scrollX) * cam.zoom;
      const screenY = (menu.y - 44 - cam.scrollY) * cam.zoom;
      uiManager.hud.updateFloatingMenuPosition(screenX, screenY);
    }
  }
}
