import Phaser from 'phaser';
import { GAME_CONFIG } from './config/gameConfig.js';
import { createPhaserConfig } from './config/phaserConfig.js';
import { CommandDispatcher } from './core/CommandDispatcher.js';
import { EventBus } from './core/EventBus.js';
import { createInitialGameState } from './core/GameState.js';
import { resolveFacing8 } from './core/MathUtils.js';
import { SimulationClock } from './core/SimulationClock.js';
import { SpatialGrid } from './core/SpatialGrid.js';
import { getResourceNodeDef } from './data/entities.js';
import { IndexedDBClient } from './persistence/IndexedDBClient.js';
import { SaveManager } from './persistence/SaveManager.js';
import { BaseRenderer } from './rendering/BaseRenderer.js';
import { BuildPreviewRenderer } from './rendering/BuildPreviewRenderer.js';
import { ChunkRenderer } from './rendering/ChunkRenderer.js';
import { EnemyRenderer } from './rendering/EnemyRenderer.js';
import { EntityRenderer } from './rendering/EntityRenderer.js';
import { FeedbackFXRenderer } from './rendering/FeedbackFXRenderer.js';
import { OcclusionSystem } from './rendering/OcclusionSystem.js';
import { BootScene } from './rendering/scenes/BootScene.js';
import { WorldScene } from './rendering/scenes/WorldScene.js';
import { BaseBuildingSystem } from './systems/BaseBuildingSystem.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { CraftingSystem } from './systems/CraftingSystem.js';
import { EnemyAISystem } from './systems/EnemyAISystem.js';
import { EquipmentSystem } from './systems/EquipmentSystem.js';
import { GatheringSystem } from './systems/GatheringSystem.js';
import { InventorySystem } from './systems/InventorySystem.js';
import { MovementSystem } from './systems/MovementSystem.js';
import { ProgressionSystem } from './systems/ProgressionSystem.js';
import { WorldChunkSystem } from './systems/WorldChunkSystem.js';
import { UIManager } from './ui/UIManager.js';

export async function bootstrapGame() {
  const gameContainer = document.getElementById('game-container');
  const overlayRoot = document.getElementById('ui-overlay');
  if (!gameContainer || !overlayRoot) {
    throw new Error('Container game atau overlay UI tidak ditemukan.');
  }

  const gameState = createInitialGameState();
  const eventBus = new EventBus();
  const dispatcher = new CommandDispatcher(eventBus);
  const spatialGrid = new SpatialGrid(128);
  const worldChunkSystem = new WorldChunkSystem(gameState, spatialGrid, eventBus);
  const inventorySystem = new InventorySystem(gameState, eventBus);
  const equipmentSystem = new EquipmentSystem(gameState, inventorySystem, eventBus);
  const craftingSystem = new CraftingSystem(gameState, inventorySystem, eventBus);
  const baseBuildingSystem = new BaseBuildingSystem({
    gameState,
    spatialGrid,
    inventorySystem,
    eventBus,
  });
  const gatheringSystem = new GatheringSystem(
    gameState,
    spatialGrid,
    inventorySystem,
    worldChunkSystem,
    eventBus
  );
  const movementSystem = new MovementSystem(
    gameState,
    spatialGrid,
    worldChunkSystem,
    eventBus
  );
  const progressionSystem = new ProgressionSystem({
    gameState,
    equipmentSystem,
    worldChunkSystem,
    eventBus,
  });
  const enemyAISystem = new EnemyAISystem({
    gameState,
    spatialGrid,
    eventBus,
  });
  const combatSystem = new CombatSystem({
    gameState,
    inventorySystem,
    equipmentSystem,
    progressionSystem,
    enemyAISystem,
    eventBus,
  });
  enemyAISystem.setCombatSystem(combatSystem);
  const simulationClock = new SimulationClock(
    GAME_CONFIG.FIXED_STEP_MS,
    GAME_CONFIG.MAX_FRAME_DELTA_MS
  );

  const dbClient = new IndexedDBClient();
  const saveManager = new SaveManager({
    dbClient,
    gameState,
    inventorySystem,
    equipmentSystem,
    baseBuildingSystem,
    eventBus,
  });

  // Hydrate persistent save from IndexedDB before rendering world
  await saveManager.loadOrInitialize();

  let phaserGame = null;
  let lastSavedX = gameState.player.x;
  let lastSavedY = gameState.player.y;

  // Track movement distance for debounced player position auto-save
  const originalUpdate = movementSystem.update.bind(movementSystem);
  movementSystem.update = (dtSec, nowMs) => {
    originalUpdate(dtSec, nowMs);
    const dx = gameState.player.x - lastSavedX;
    const dy = gameState.player.y - lastSavedY;
    if (dx * dx + dy * dy > 48 * 48) {
      lastSavedX = gameState.player.x;
      lastSavedY = gameState.player.y;
      saveManager.markPlayerDirty();
    }
  };

  dispatcher.register('SET_MOVE_INPUT', ({ moveX, moveY }) => {
    movementSystem.setMoveInput(moveX, moveY);
    return { ok: true };
  });

  dispatcher.register('TRIGGER_DODGE', () => {
    const res = movementSystem.triggerDodge();
    if (res.ok) saveManager.markPlayerDirty();
    return res;
  });

  const executeStructureInteraction = (s) => {
    if (!s) return { ok: false, reason: 'NO_STRUCTURE' };
    if (s.category === 'door') {
      const res = baseBuildingSystem.toggleDoor(s.structureId || s.id);
      if (res.ok) saveManager.flushDirty();
      return res;
    }
    if (s.category === 'storage') {
      eventBus.emit('OPEN_CHEST', { structureId: s.structureId || s.id });
      return { ok: true, structureId: s.structureId || s.id };
    }
    if (s.category === 'station') {
      eventBus.emit('OPEN_CRAFTING_STATION', { station: s.stationType || 'workbench' });
      return { ok: true, station: s.stationType };
    }
    return { ok: false, reason: 'NOT_INTERACTIVE' };
  };

  const executeNodeInteraction = (node, chunkKey, actionId = null) => {
    const p = gameState.player;
    p.facing = resolveFacing8(node.x - p.x, node.y - p.y, p.facing);
    p.actionTimerMs = 180;
    p.state = 'ACTION';
    eventBus.emit('PLAYER_ACTION_TRIGGERED', {
      x: p.x,
      y: p.y,
      facing: p.facing,
      target: { id: node.id, chunkKey, kind: node.kind, x: node.x, y: node.y },
      actionId,
    });
    return gatheringSystem.interactWithTarget(
      { id: node.id, chunkKey, kind: node.kind, x: node.x, y: node.y },
      Date.now(),
      actionId
    );
  };

  eventBus.on('AUTO_APPROACH_ARRIVED', ({ target }) => {
    if (!target) return;
    if (target.kind === 'structure') {
      executeStructureInteraction(target);
      return;
    }
    if (target.kind === 'node') {
      const chunk = gameState.world.activeChunks.get(target.chunkKey);
      const node = chunk?.props?.find((pr) => pr.id === target.id);
      if (!node) return;
      if (target.actionId) {
        executeNodeInteraction(node, target.chunkKey, target.actionId);
        return;
      }
      const def = getResourceNodeDef(node.kind);
      const actions = gatheringSystem.getAvailableActionsForNode(node);
      if (target.openMenu && def?.gatherActions?.length > 1 && actions.length > 0) {
        gameState.uiFlags.floatingNodeMenu = {
          propId: node.id,
          chunkKey: target.chunkKey,
          kind: node.kind,
          title: def.nameId,
          x: node.x,
          y: node.y,
          actions,
        };
        gameState.uiFlags.hudDirty = true;
      } else {
        executeNodeInteraction(node, target.chunkKey, null);
      }
    }
  });

  dispatcher.register('EXECUTE_FLOATING_ACTION', ({ actionId } = {}) => {
    const menu = gameState.uiFlags.floatingNodeMenu;
    gameState.uiFlags.floatingNodeMenu = null;
    gameState.uiFlags.hudDirty = true;
    if (!menu || !actionId) return { ok: false, reason: 'NO_MENU' };

    const chunk = gameState.world.activeChunks.get(menu.chunkKey);
    const node = chunk?.props?.find((pr) => pr.id === menu.propId);
    if (!node) return { ok: false, reason: 'NODE_MISSING' };

    const dist = Math.hypot(node.x - gameState.player.x, node.y - gameState.player.y);
    if (dist <= 85) {
      return executeNodeInteraction(node, menu.chunkKey, actionId);
    }

    movementSystem.setAutoApproachTarget({
      kind: 'node',
      id: node.id,
      chunkKey: menu.chunkKey,
      nodeKind: node.kind,
      actionId,
      x: node.x,
      y: node.y,
      reachPx: 72,
    });
    return { ok: true, approaching: true };
  });

  dispatcher.register('TRIGGER_ACTION', (payload = {}) => {
    if (gameState.uiFlags.floatingNodeMenu) {
      gameState.uiFlags.floatingNodeMenu = null;
      gameState.uiFlags.hudDirty = true;
    }

    if (gameState.base?.buildMode?.active) {
      const res = baseBuildingSystem.placeStructure();
      if (res.ok) saveManager.flushDirty();
      return res;
    }

    const actionId = payload?.actionId || null;
    const actionRes = movementSystem.triggerPrimaryAction(actionId);
    if (!actionRes.ok) return actionRes;
    if (actionId) {
      if (actionRes.target) {
        return gatheringSystem.interactWithTarget(actionRes.target, Date.now(), actionId);
      }
      return { ok: false, reason: 'NO_TARGET' };
    }
    if (actionRes.enemyTarget) {
      return combatSystem.performPlayerAttack(Date.now(), { bypassCooldown: true });
    }
    if (actionRes.structureTarget) {
      return executeStructureInteraction(actionRes.structureTarget);
    }
    if (actionRes.target) {
      return gatheringSystem.interactWithTarget(actionRes.target);
    }
    return combatSystem.performPlayerAttack(Date.now(), { bypassCooldown: true });
  });

  dispatcher.register('TOGGLE_BUILD_MODE', ({ active }) => {
    return baseBuildingSystem.setBuildMode(active);
  });

  dispatcher.register('SELECT_BUILDING', ({ buildingId }) => {
    return baseBuildingSystem.selectBuilding(buildingId);
  });

  dispatcher.register('PLACE_STRUCTURE', () => {
    const res = baseBuildingSystem.placeStructure();
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('DEMOLISH_STRUCTURE', () => {
    const res = baseBuildingSystem.demolishAtTile();
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('DEPOSIT_TO_CHEST', ({ structureId, instanceId, qty }) => {
    const res = baseBuildingSystem.depositToChest(structureId, instanceId, qty);
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('WITHDRAW_FROM_CHEST', ({ structureId, instanceId, qty }) => {
    const res = baseBuildingSystem.withdrawFromChest(structureId, instanceId, qty);
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('USE_QUICK_CONSUMABLE', ({ slotIndex }) => {
    const consumables = gameState.inventory.items.filter(
      (it) => it.containerId === 'player_bag' && it.itemType === 'consumable' && it.quantity > 0
    );
    const item = consumables[slotIndex] || null;
    if (!item) {
      eventBus.emit('QUICK_SLOT_EMPTY', { slotIndex });
      return { ok: false, reason: 'EMPTY' };
    }
    return inventorySystem.useItem(item.instanceId);
  });

  dispatcher.register('USE_ITEM', ({ instanceId }) =>
    inventorySystem.useItem(instanceId)
  );

  dispatcher.register('DROP_ITEM', ({ instanceId, quantity }) =>
    inventorySystem.removeQuantity(instanceId, quantity)
  );

  dispatcher.register('CRAFT_ITEM', ({ recipeId, slotSelections }) => {
    const res = craftingSystem.craft(recipeId, slotSelections);
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('EQUIP_ITEM', ({ instanceId }) => {
    const res = equipmentSystem.equipItem(instanceId);
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('UNEQUIP_ITEM', ({ slotId }) => {
    const res = equipmentSystem.unequipSlot(slotId);
    if (res.ok) saveManager.flushDirty();
    return res;
  });

  dispatcher.register('RETURN_TO_BASE', () => {
    const res = movementSystem.returnToBase();
    saveManager.markPlayerDirty();
    return res;
  });

  dispatcher.register('SET_JOYSTICK_MODE', ({ mode }) => {
    gameState.settings.joystickMode = mode === 'dynamic' ? 'dynamic' : 'fixed';
    saveManager.markSettingsDirty();
    return { ok: true };
  });

  dispatcher.register('SET_TARGET_FPS', ({ fps }) => {
    const validFps = fps === 60 ? 60 : 30;
    gameState.settings.targetFps = validFps;
    if (phaserGame && phaserGame.loop) {
      phaserGame.loop.targetFps = validFps;
    }
    saveManager.markSettingsDirty();
    return { ok: true, fps: validFps };
  });

  dispatcher.register('RESET_SAVE_DATA', async () => {
    await saveManager.resetAllData();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
    return { ok: true };
  });

  const uiManager = new UIManager({
    overlayRoot,
    dispatcher,
    eventBus,
    inventorySystem,
    craftingSystem,
    equipmentSystem,
    baseBuildingSystem,
    getState: () => gameState,
  });

  const phaserConfig = createPhaserConfig({
    parent: gameContainer,
    scenes: [BootScene, WorldScene],
    targetFps: gameState.settings.targetFps,
  });

  phaserGame = new Phaser.Game(phaserConfig);
  phaserGame.registry.set('outlandRuntime', {
    gameState,
    eventBus,
    dispatcher,
    spatialGrid,
    worldChunkSystem,
    inventorySystem,
    equipmentSystem,
    craftingSystem,
    baseBuildingSystem,
    gatheringSystem,
    movementSystem,
    progressionSystem,
    enemyAISystem,
    combatSystem,
    simulationClock,
    saveManager,
    uiManager,
    executeStructureInteraction,
    executeNodeInteraction,
    BaseRenderer,
    BuildPreviewRenderer,
    ChunkRenderer,
    EntityRenderer,
    EnemyRenderer,
    OcclusionSystem,
    FeedbackFXRenderer,
  });

  uiManager.flushDirty(gameState);

  return {
    gameState,
    dispatcher,
    phaserGame,
    saveManager,
  };
}
