import Phaser from 'phaser';
import { GAME_CONFIG } from './config/gameConfig.js';
import { createPhaserConfig } from './config/phaserConfig.js';
import { CommandDispatcher } from './core/CommandDispatcher.js';
import { EventBus } from './core/EventBus.js';
import { createInitialGameState } from './core/GameState.js';
import { SimulationClock } from './core/SimulationClock.js';
import { SpatialGrid } from './core/SpatialGrid.js';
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

  dispatcher.register('TRIGGER_ACTION', () => {
    if (gameState.base?.buildMode?.active) {
      const res = baseBuildingSystem.placeStructure();
      if (res.ok) saveManager.flushDirty();
      return res;
    }

    const actionRes = movementSystem.triggerPrimaryAction();
    if (!actionRes.ok) return actionRes;
    if (actionRes.enemyTarget) {
      return combatSystem.performPlayerAttack(Date.now(), { bypassCooldown: true });
    }
    if (actionRes.structureTarget) {
      const s = actionRes.structureTarget;
      if (s.category === 'door') {
        const res = baseBuildingSystem.toggleDoor(s.id);
        if (res.ok) saveManager.flushDirty();
        return res;
      }
      if (s.category === 'storage') {
        eventBus.emit('OPEN_CHEST', { structureId: s.id });
        return { ok: true, structureId: s.id };
      }
      if (s.category === 'station') {
        eventBus.emit('OPEN_CRAFTING_STATION', { station: s.stationType || 'workbench' });
        return { ok: true, station: s.stationType };
      }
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
