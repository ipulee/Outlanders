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

test('Multi-action resource nodes support bare-handed branch/leaf/pebble gathering without felling primary node', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  // Intentionally do NOT seed tools so player gathers bare-handed
  const gathering = new GatheringSystem(state, grid, inv, world, bus);
  const now = 1_700_000_000_000;
  world.syncActiveWindow(true, now);

  const baseChunk = state.world.activeChunks.get('2_2');
  const pine = baseChunk.props.find((pr) => pr.kind === 'tree_pine');
  const boulder = baseChunk.props.find((pr) => pr.kind === 'rock_boulder');
  assert.ok(pine);
  assert.ok(boulder);

  // Chopping trunk without axe still fails
  const chopNoTool = gathering.interactWithTarget(pine, now, 'chop_trunk');
  assert.equal(chopNoTool.ok, false);
  assert.equal(chopNoTool.reason, 'NO_TOOL');

  // Gathering branch & leaf works bare-handed up to maxCharges (2)
  const br1 = gathering.interactWithTarget(pine, now, 'gather_branch');
  assert.equal(br1.ok, true);
  assert.equal(br1.depleted, false);
  assert.equal(br1.remaining, 1);
  assert.ok(br1.gained.some((g) => g.materialId === 'mat_branch'));

  const br2 = gathering.interactWithTarget(pine, now, 'gather_branch');
  assert.equal(br2.ok, true);
  assert.equal(br2.remaining, 0);
  assert.equal(br2.secondaryDepleted, true);

  const br3 = gathering.interactWithTarget(pine, now, 'gather_branch');
  assert.equal(br3.ok, false);
  assert.equal(br3.reason, 'ACTION_EXHAUSTED');

  const lf1 = gathering.interactWithTarget(pine, now, 'gather_leaf');
  assert.equal(lf1.ok, true);
  assert.equal(lf1.foliageDepleted, false);
  assert.ok(lf1.gained.some((g) => g.materialId === 'mat_leaf'));

  const lf2 = gathering.interactWithTarget(pine, now, 'gather_leaf');
  assert.equal(lf2.ok, true);
  assert.equal(lf2.remaining, 0);
  assert.equal(lf2.foliageDepleted, true);
  assert.equal(pine.foliageDepleted, true);

  // Tree node itself remains active in chunk & spatialGrid
  assert.equal(baseChunk.props.some((p) => p.id === pine.id), true);

  // Rock pebble gathering works without pickaxe and yields mat_flint
  const pb1 = gathering.interactWithTarget(boulder, now, 'gather_pebble');
  assert.equal(pb1.ok, true);
  assert.equal(pb1.remaining, 1);
  assert.ok(pb1.gained.some((g) => g.materialId === 'mat_flint'));

  // Verify mat_branch and mat_leaf carry wood_fiber domain
  const branchItem = inv.getBagItems().find((it) => it.templateId === 'mat_branch');
  const leafItem = inv.getBagItems().find((it) => it.templateId === 'mat_leaf');
  assert.equal(branchItem.attributeDomain, 'wood_fiber');
  assert.equal(leafItem.attributeDomain, 'wood_fiber');
});

test('Multi-action charges persist across SaveManager reload and stay compatible with legacy numeric respawnAtMs deltas', async () => {
  const dbClient = createMemoryDbClient();
  const now = 1_700_000_000_000;

  // Inject a legacy numeric chunk delta before Session 1 loads
  await dbClient.put('world_chunks', {
    chunkKey: '2_2',
    zoneId: 'homestead_base',
    cx: 2,
    cy: 2,
    depletedNodes: {
      prop_2_2_5: now + 60_000, // Legacy numeric respawnAtMs for berry bush
    },
  });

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
  world1.syncActiveWindow(true, now);

  const chunk1 = state1.world.activeChunks.get('2_2');
  // Legacy numeric depleted node must stay absent before respawnAtMs
  assert.equal(chunk1.props.some((p) => p.id === 'prop_2_2_5'), false);

  const pine1 = chunk1.props.find((p) => p.kind === 'tree_pine');
  assert.ok(pine1);
  gathering1.interactWithTarget(pine1, now, 'gather_leaf');
  gathering1.interactWithTarget(pine1, now, 'gather_leaf');
  assert.equal(pine1.foliageDepleted, true);

  await save1.flushDirty(true);

  // Session 2 reload before secondary respawn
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
  world2.syncActiveWindow(true, now + 10_000);

  const chunk2 = state2.world.activeChunks.get('2_2');
  const pine2 = chunk2.props.find((p) => p.id === pine1.id);
  assert.ok(pine2);
  assert.equal(pine2.actionCharges.gather_leaf, 0);
  assert.equal(pine2.actionCharges.gather_branch, 2);
  assert.equal(pine2.foliageDepleted, true);

  // After secondary respawn timer expires (90s), foliage & charges recover
  world2.processRespawns(now + 95_000);
  assert.equal(pine2.actionCharges.gather_leaf, 2);
  assert.equal(pine2.foliageDepleted, false);
});



