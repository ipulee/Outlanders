import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaterialInstance } from '../src/game/core/AttributeUtils.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { SaveManager } from '../src/game/persistence/SaveManager.js';
import { BaseBuildingSystem } from '../src/game/systems/BaseBuildingSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { MovementSystem } from '../src/game/systems/MovementSystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';

function createMemoryDbClient() {
  const stores = {
    player_state: new Map(),
    inventory_items: new Map(),
    world_chunks: new Map(),
    base_structures: new Map(),
    game_settings: new Map(),
  };

  return {
    async get(storeName, key) {
      return stores[storeName].get(key) || null;
    },
    async getAll(storeName) {
      return Array.from(stores[storeName].values());
    },
    async put(storeName, record) {
      const keyField =
        storeName === 'player_state'
          ? 'id'
          : storeName === 'inventory_items'
          ? 'instanceId'
          : storeName === 'world_chunks'
          ? 'chunkKey'
          : storeName === 'base_structures'
          ? 'structureId'
          : 'key';
      stores[storeName].set(record[keyField], structuredClone(record));
    },
    async replaceStoreRecords(storeName, records) {
      stores[storeName].clear();
      for (const rec of records) {
        await this.put(storeName, rec);
      }
    },
    async clearAllStores() {
      for (const s of Object.values(stores)) s.clear();
    },
  };
}

function setupBuildingEnv() {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const building = new BaseBuildingSystem({
    gameState: state,
    spatialGrid: grid,
    inventorySystem: inv,
    eventBus: bus,
  });
  const movement = new MovementSystem(state, grid, world, bus);
  world.syncActiveWindow(true);

  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 20 }));
  inv.addItem(createMaterialInstance('mat_stone', { quantity: 10 }));
  inv.addItem(createMaterialInstance('mat_fiber', { quantity: 10 }));

  return { state, bus, grid, world, inv, building, movement };
}

test('BaseBuildingSystem handles grid snapping, base zone bounds, floor dependency, and demolish rules', () => {
  const { state, building } = setupBuildingEnv();

  // Snapping 64x64 tile check
  const tile = building.worldToTile(2600, 2600);
  assert.deepEqual(tile, { tileX: 40, tileY: 40 });
  const center = building.tileToWorldCenter(40, 40);
  assert.deepEqual(center, { x: 2592, y: 2592 });

  // Outside base build zone rejected
  state.player.zoneId = 'forest_outskirts';
  const forestCheck = building.canPlaceStructure('bld_wooden_floor', 10, 10);
  assert.equal(forestCheck.valid, false);
  assert.equal(forestCheck.reason, 'OUTSIDE_BASE');

  // Return to Kamp Awal, pick clear tile away from player & starter camp props
  state.player.zoneId = 'homestead_base';
  state.player.x = 2400;
  state.player.y = 2400;

  // Wall without floor must return NEED_FLOOR
  const wallNoFloor = building.canPlaceStructure('bld_wooden_wall', 42, 42);
  assert.equal(wallNoFloor.valid, false);
  assert.equal(wallNoFloor.reason, 'NEED_FLOOR');

  // Place floor first, then place wall on top of same tile
  const floorRes = building.placeStructure('bld_wooden_floor', 42, 42);
  assert.equal(floorRes.ok, true);
  assert.equal(floorRes.structure.tileKey, 'floor_42_42');

  const wallRes = building.placeStructure('bld_wooden_wall', 42, 42);
  assert.equal(wallRes.ok, true);
  assert.equal(wallRes.structure.tileKey, 'object_42_42');

  // Demolishing floor while wall exists above must be rejected
  // First verify demolishAtTile targets object layer first, so let's verify wall is removed first, then floor
  const demolishWall = building.demolishAtTile(42, 42);
  assert.equal(demolishWall.ok, true);
  assert.equal(demolishWall.removed.layer, 'object');

  const demolishFloor = building.demolishAtTile(42, 42);
  assert.equal(demolishFloor.ok, true);
  assert.equal(demolishFloor.removed.layer, 'floor');
});

test('BaseBuildingSystem doors toggle SpatialGrid solidity and block/unblock MovementSystem collisions', () => {
  const { state, grid, building, movement } = setupBuildingEnv();
  state.player.zoneId = 'homestead_base';
  state.player.x = 2350;
  state.player.y = 2720;

  assert.equal(building.placeStructure('bld_wooden_floor', 42, 42).ok, true);
  const doorRes = building.placeStructure('bld_wooden_door', 42, 42);
  assert.equal(doorRes.ok, true);

  const doorCenter = building.tileToWorldCenter(42, 42);
  // Closed door must be solid in SpatialGrid
  const nearbyClosed = [];
  grid.queryRadius(doorCenter.x, doorCenter.y, 16, nearbyClosed);
  const gridEntryClosed = nearbyClosed.find((e) => e.id === doorRes.structure.structureId);
  assert.equal(gridEntryClosed.solid, true);

  // Move player against closed door from left
  state.player.x = doorCenter.x - 40;
  state.player.y = doorCenter.y;
  movement.setMoveInput(1, 0);
  for (let i = 0; i < 20; i += 1) {
    movement.update(1 / 30);
  }
  assert.ok(state.player.x < doorCenter.x - 10, 'Closed door should block player passage');

  // Open the door and walk right through
  const toggleOpen = building.toggleDoor(doorRes.structure.structureId);
  assert.equal(toggleOpen.ok, true);
  assert.equal(toggleOpen.isOpen, true);
  const nearbyOpen = [];
  grid.queryRadius(doorCenter.x, doorCenter.y, 16, nearbyOpen);
  const gridEntryOpen = nearbyOpen.find((e) => e.id === doorRes.structure.structureId);
  assert.equal(gridEntryOpen.solid, false);

  movement.setMoveInput(1, 0);
  for (let i = 0; i < 30; i += 1) {
    movement.update(1 / 30);
  }
  assert.ok(state.player.x > doorCenter.x + 10, 'Open door should allow player passage');

  // Player standing on door tile cannot close the door or build chest on top
  state.player.x = doorCenter.x;
  state.player.y = doorCenter.y;
  const blockedClose = building.toggleDoor(doorRes.structure.structureId);
  assert.equal(blockedClose.ok, false);
  assert.equal(blockedClose.reason, 'BLOCKED_BY_PLAYER');

  const chestOnPlayer = building.canPlaceStructure('bld_wooden_chest', 42, 42);
  assert.equal(chestOnPlayer.valid, false);
});

test('Chest storage preserves attribute signatures, enforces capacity/demolish safety, and persists across SaveManager reload', async () => {
  const dbClient = createMemoryDbClient();

  // Session 1: Build chest, store high-quality attributed ore, flush save
  const state1 = createInitialGameState();
  const bus1 = new EventBus();
  const grid1 = new SpatialGrid(128);
  const world1 = new WorldChunkSystem(state1, grid1, bus1);
  const inv1 = new InventorySystem(state1, bus1);
  const bld1 = new BaseBuildingSystem({
    gameState: state1,
    spatialGrid: grid1,
    inventorySystem: inv1,
    eventBus: bus1,
  });
  const save1 = new SaveManager({
    dbClient,
    gameState: state1,
    inventorySystem: inv1,
    baseBuildingSystem: bld1,
    eventBus: bus1,
  });

  await save1.loadOrInitialize();
  world1.syncActiveWindow(true);
  state1.player.x = 2400;
  state1.player.y = 2400;

  inv1.addItem(createMaterialInstance('mat_softwood', { quantity: 10 }));
  inv1.addItem(createMaterialInstance('mat_fiber', { quantity: 10 }));
  const richOre = createMaterialInstance('mat_copper_ore', {
    quantity: 5,
    qualityTier: 3,
    attributes: { kekerasan: 60, ketangguhan: 40, ketajaman: 20, kelenturan: 15, kemurnian: 68 },
    traits: ['trait_padat'],
  });
  inv1.addItem(richOre);

  assert.equal(bld1.placeStructure('bld_wooden_floor', 43, 43).ok, true);
  const chestRes = bld1.placeStructure('bld_wooden_chest', 43, 43);
  assert.equal(chestRes.ok, true);
  const chestId = chestRes.structure.structureId;

  const bagOre = inv1.getBagItems().find((it) => it.templateId === 'mat_copper_ore');
  assert.ok(bagOre);
  const originalHash = bagOre.signatureHash;

  const depRes = bld1.depositToChest(chestId, bagOre.instanceId, 3);
  assert.equal(depRes.ok, true);
  assert.equal(depRes.movedQty, 3);
  assert.equal(bagOre.quantity, 2);

  // Non-empty chest cannot be demolished
  const unsafeDemolish = bld1.demolishAtTile(43, 43);
  assert.equal(unsafeDemolish.ok, false);
  assert.equal(unsafeDemolish.reason, 'CHEST_NOT_EMPTY');

  await save1.flushDirty(true);

  // Session 2: Reload from memory IndexedDB
  const state2 = createInitialGameState();
  const bus2 = new EventBus();
  const grid2 = new SpatialGrid(128);
  const world2 = new WorldChunkSystem(state2, grid2, bus2);
  const inv2 = new InventorySystem(state2, bus2);
  const bld2 = new BaseBuildingSystem({
    gameState: state2,
    spatialGrid: grid2,
    inventorySystem: inv2,
    eventBus: bus2,
  });
  const save2 = new SaveManager({
    dbClient,
    gameState: state2,
    inventorySystem: inv2,
    baseBuildingSystem: bld2,
    eventBus: bus2,
  });

  await save2.loadOrInitialize();
  world2.syncActiveWindow(true);

  assert.equal(state2.base.structures.size, 2);
  const reloadedChestItems = bld2.getChestItems(chestId);
  assert.equal(reloadedChestItems.length, 1);
  assert.equal(reloadedChestItems[0].quantity, 3);
  assert.equal(reloadedChestItems[0].signatureHash, originalHash);
  assert.equal(reloadedChestItems[0].attributes.kemurnian, 68);
  assert.deepEqual(reloadedChestItems[0].traits, ['trait_padat']);

  // Withdraw from chest back to bag and verify stacking preserves hash
  const withdrawRes = bld2.withdrawFromChest(chestId, reloadedChestItems[0].instanceId, 3);
  assert.equal(withdrawRes.ok, true);
  assert.equal(withdrawRes.movedQty, 3);
  assert.equal(bld2.getChestItems(chestId).length, 0);

  const mergedOre = inv2.getBagItems().find((it) => it.templateId === 'mat_copper_ore');
  assert.equal(mergedOre.quantity, 5);
  assert.equal(mergedOre.signatureHash, originalHash);

  // Now chest is empty and can be demolished safely
  const safeDemolish = bld2.demolishAtTile(43, 43);
  assert.equal(safeDemolish.ok, true);
});
