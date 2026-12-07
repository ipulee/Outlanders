import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { SaveManager } from '../src/game/persistence/SaveManager.js';
import { GatheringSystem } from '../src/game/systems/GatheringSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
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

test('GatheringSystem enforces tool requirements, tool tier, durability, and chunk respawn delta', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  inv.seedStarterInventory();

  const gathering = new GatheringSystem(state, grid, inv, world, bus);
  const now = 1_700_000_000_000;
  world.syncActiveWindow(true, now);

  // Inject test nodes in active base chunk
  const baseChunk = state.world.activeChunks.get('2_2');
  const pine = world._buildProp('2_2', 'test_pine', 'tree_pine', 2300, 2300);
  const hardwood = world._buildProp('2_2', 'test_hardwood', 'tree_hardwood', 2400, 2300);
  const boulder = world._buildProp('2_2', 'test_boulder', 'rock_boulder', 2500, 2300);
  baseChunk.props.push(pine, hardwood, boulder);
  grid.insert(pine);
  grid.insert(hardwood);
  grid.insert(boulder);

  // 1. Hardwood (tier 2) rejects Tier 1 axe
  const tierReject = gathering.interactWithTarget(hardwood, now);
  assert.equal(tierReject.ok, false);
  assert.equal(tierReject.reason, 'TOOL_TIER_LOW');

  // 2. Pine tree (tier 1, 45 HP) depletes in 3 hits with 15-power starter axe
  const axeBefore = inv.getBestToolForType('axe').durability;
  const hit1 = gathering.interactWithTarget(pine, now);
  assert.equal(hit1.ok, true);
  assert.equal(hit1.depleted, false);
  gathering.interactWithTarget(pine, now);
  const hit3 = gathering.interactWithTarget(pine, now);
  assert.equal(hit3.ok, true);
  assert.equal(hit3.depleted, true);
  assert.equal(inv.getBestToolForType('axe').durability, axeBefore - 3);
  assert.ok(state.world.chunkDeltas.get('2_2').depletedNodes.test_pine.respawnAt > now);

  // 3. Removing pickaxe rejects mining
  const pickaxe = inv.getBestToolForType('pickaxe');
  inv.removeQuantity(pickaxe.instanceId, 1);
  const noToolRes = gathering.interactWithTarget(boulder, now);
  assert.equal(noToolRes.ok, false);
  assert.equal(noToolRes.reason, 'NO_TOOL');
});

test('SaveManager persists player state, attribute-bearing inventory, and chunk deltas across reload', async () => {
  const dbClient = createMemoryDbClient();

  // Session 1: Move, gather, and flush to persistence
  const state1 = createInitialGameState();
  const bus1 = new EventBus();
  const grid1 = new SpatialGrid(128);
  const world1 = new WorldChunkSystem(state1, grid1, bus1);
  const inv1 = new InventorySystem(state1, bus1);
  const gathering1 = new GatheringSystem(state1, grid1, inv1, world1, bus1);
  const save1 = new SaveManager({
    dbClient,
    gameState: state1,
    inventorySystem: inv1,
    eventBus: bus1,
  });

  await save1.loadOrInitialize();
  const now = 1_700_000_000_000;
  world1.syncActiveWindow(true, now);
  state1.player.x = 2650;
  state1.player.y = 2620;
  save1.markPlayerDirty();

  const baseChunk = state1.world.activeChunks.get('2_2');
  const berryBush = baseChunk.props.find((pr) => pr.kind === 'bush_berry');
  assert.ok(berryBush);
  const gatherRes = gathering1.interactWithTarget(berryBush, now);
  assert.equal(gatherRes.depleted, true);

  await save1.flushDirty(true);

  // Session 2: Fresh GameState hydrated from same dbClient
  const state2 = createInitialGameState();
  const bus2 = new EventBus();
  const grid2 = new SpatialGrid(128);
  const world2 = new WorldChunkSystem(state2, grid2, bus2);
  const inv2 = new InventorySystem(state2, bus2);
  const save2 = new SaveManager({
    dbClient,
    gameState: state2,
    inventorySystem: inv2,
    eventBus: bus2,
  });

  await save2.loadOrInitialize();
  world2.syncActiveWindow(true, now + 5000);

  assert.equal(state2.player.x, 2650);
  assert.equal(state2.player.y, 2620);
  assert.equal(inv2.getBagItems().length, inv1.getBagItems().length);

  // Depleted berry bush must stay absent on reload before respawnAt
  const reloadedChunk = state2.world.activeChunks.get('2_2');
  assert.equal(
    reloadedChunk.props.some((pr) => pr.id === berryBush.id),
    false
  );

  // After respawn time passes, node regenerates deterministically
  world2.syncActiveWindow(true, now + 300_000);
  const respawnedChunk = state2.world.activeChunks.get('2_2');
  assert.equal(
    respawnedChunk.props.some((pr) => pr.id === berryBush.id),
    true
  );
});

test('MovementSystem nearbyTarget carries chunkKey so GatheringSystem can gather, chop, and mine via TRIGGER_ACTION flow', async () => {
  const { MovementSystem } = await import('../src/game/systems/MovementSystem.js');

  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  inv.seedStarterInventory();
  const gathering = new GatheringSystem(state, grid, inv, world, bus);
  const movement = new MovementSystem(state, grid, world, bus);

  world.syncActiveWindow(true);
  const baseChunk = state.world.activeChunks.get('2_2');
  const targets = [
    baseChunk.props.find((pr) => pr.kind === 'bush_berry'),
    baseChunk.props.find((pr) => pr.kind === 'tree_pine'),
    baseChunk.props.find((pr) => pr.kind === 'rock_boulder'),
  ];

  for (const target of targets) {
    assert.ok(target);
    state.player.x = target.x - 38;
    state.player.y = target.y;
    state.player.actionCooldownMs = 0;
    movement.update(1 / 30);

    assert.ok(state.player.nearbyTarget, `nearbyTarget should exist for ${target.kind}`);
    assert.equal(state.player.nearbyTarget.chunkKey, '2_2');

    // Repeat hits until depleted
    let depleted = false;
    for (let hit = 0; hit < 5 && !depleted; hit += 1) {
      state.player.actionCooldownMs = 0;
      const actionRes = movement.triggerPrimaryAction();
      assert.equal(actionRes.ok, true);
      const gatherRes = gathering.interactWithTarget(actionRes.target);
      assert.equal(gatherRes.ok, true);
      depleted = gatherRes.depleted;
    }
    assert.equal(depleted, true, `${target.kind} should deplete cleanly`);
  }
});

test('SaveManager queues and executes _pendingFlush when flushDirty is called concurrently', async () => {
  const dbClient = createMemoryDbClient();
  let releaseFirstWrite;
  const originalPut = dbClient.put.bind(dbClient);
  let putCalls = 0;
  dbClient.put = async (storeName, record) => {
    putCalls += 1;
    if (putCalls === 1) {
      await new Promise((resolve) => {
        releaseFirstWrite = resolve;
      });
    }
    return originalPut(storeName, record);
  };

  const state = createInitialGameState();
  const bus = new EventBus();
  const inv = new InventorySystem(state, bus);
  const save = new SaveManager({ dbClient, gameState: state, inventorySystem: inv, eventBus: bus });

  state.player.x = 2600;
  state.dirtyStores.player = true;
  const firstFlush = save.flushDirty();

  // While firstFlush is suspended inside db.put, mutate state & request second flush
  state.player.x = 2777;
  state.dirtyStores.player = true;
  const secondFlush = save.flushDirty(true);

  releaseFirstWrite();
  await Promise.all([firstFlush, secondFlush]);

  const savedPlayer = await dbClient.get('player_state', 'active_player');
  assert.equal(savedPlayer.worldX, 2777);
});


