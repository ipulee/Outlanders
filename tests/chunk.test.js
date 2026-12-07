import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/game/config/gameConfig.js';
import { createEquipmentInstance } from '../src/game/core/AttributeUtils.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { ObjectPool } from '../src/game/rendering/ObjectPool.js';
import { EquipmentSystem } from '../src/game/systems/EquipmentSystem.js';
import { GatheringSystem } from '../src/game/systems/GatheringSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { WorldChunkSystem, makeChunkKey } from '../src/game/systems/WorldChunkSystem.js';

test('WorldChunkSystem loads exact 3x3 active window around Kamp Awal and swaps 3 chunks cleanly', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);

  let zoneChanges = 0;
  bus.on('ZONE_CHANGED', () => {
    zoneChanges += 1;
  });

  const initialDiff = world.syncActiveWindow(true);
  assert.equal(initialDiff.loaded.length, 9);
  assert.equal(initialDiff.unloaded.length, 0);
  assert.equal(state.world.activeChunks.size, 9);
  assert.equal(state.player.zoneId, 'homestead_base');

  // Verify deterministic generation: calling generateChunkData twice yields identical props
  const chunkA = world.generateChunkData(1, 2);
  const chunkB = world.generateChunkData(1, 2);
  assert.equal(chunkA.tiles.length, GAME_CONFIG.CHUNK_TILES * GAME_CONFIG.CHUNK_TILES);
  assert.deepEqual(chunkA.props, chunkB.props);

  // Move player east across chunk boundary (2,2) -> (3,2)
  state.player.x = 3 * GAME_CONFIG.CHUNK_PIXEL_SIZE + 100;
  const moveDiff = world.syncActiveWindow(false);

  assert.equal(state.player.currentChunkX, 3);
  assert.equal(state.player.currentChunkY, 2);
  assert.equal(state.player.zoneId, 'outland_woods');
  assert.equal(zoneChanges, 1);
  assert.equal(moveDiff.unloaded.length, 3);
  assert.equal(moveDiff.loaded.length, 3);
  assert.equal(state.world.activeChunks.size, 9);
  assert.equal(state.world.activeChunks.has(makeChunkKey(1, 2)), false);
  assert.equal(state.world.activeChunks.has(makeChunkKey(4, 2)), true);
});

test('Biomes assign deep_forest and iron_hills deterministically with Tier 2 resource gating', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const gather = new GatheringSystem(state, grid, inv, world, bus);

  assert.equal(world.getZoneId(2, 2), 'homestead_base');
  assert.equal(world.getZoneId(3, 2), 'outland_woods');
  assert.equal(world.getZoneId(1, 4), 'deep_forest');
  assert.equal(world.getZoneId(0, 3), 'deep_forest');
  assert.equal(world.getZoneId(2, 0), 'iron_hills');
  assert.equal(world.getZoneId(4, 1), 'iron_hills');

  const deepChunk = world.generateChunkData(1, 4);
  const ironChunk = world.generateChunkData(2, 0);
  assert.equal(deepChunk.zoneId, 'deep_forest');
  assert.equal(ironChunk.zoneId, 'iron_hills');

  assert.ok(deepChunk.props.some((p) => p.kind === 'node_hardwood_tree'));
  assert.ok(ironChunk.props.some((p) => p.kind === 'node_iron_vein'));
  assert.ok(ironChunk.props.some((p) => p.kind === 'node_coal_deposit'));

  // Place player next to iron vein in iron_hills with Tier 1 pickaxe first -> rejected
  state.player.x = 2 * GAME_CONFIG.CHUNK_PIXEL_SIZE + 512;
  state.player.y = 512;
  world.syncActiveWindow(true);
  const activeIronChunk = state.world.activeChunks.get('2_0');
  const ironVein = activeIronChunk.props.find((p) => p.kind === 'node_iron_vein');
  assert.ok(ironVein);

  const stonePick = createEquipmentInstance('tool_stone_pickaxe', { toolTier: 1 });
  inv.addItem(stonePick);
  equip.equipItem(stonePick.instanceId);

  state.player.x = ironVein.x - 24;
  state.player.y = ironVein.y;
  const rejectTier = gather.interactWithTarget(ironVein);
  assert.equal(rejectTier.ok, false);
  assert.equal(rejectTier.reason, 'TOOL_TIER_LOW');

  // Equip Tier 2 iron pickaxe -> succeeds and yields mat_iron_ore upon depletion
  const ironPick = createEquipmentInstance('tool_iron_pickaxe', {
    toolTier: 2,
    derivedStats: { toolPower: 40, damage: 22, maxDurability: 140, attackSpeed: 1, critChancePct: 5 },
  });
  inv.addItem(ironPick);
  equip.equipItem(ironPick.instanceId);

  let depleted = false;
  for (let i = 0; i < 6; i += 1) {
    state.player.actionCooldownMs = 0;
    const hit = gather.interactWithTarget(ironVein);
    assert.equal(hit.ok, true);
    if (hit.depleted) {
      depleted = true;
      break;
    }
  }
  assert.equal(depleted, true);
  const ironOreQty = inv
    .getBagItems()
    .filter((it) => it.templateId === 'mat_iron_ore')
    .reduce((sum, it) => sum + it.quantity, 0);
  assert.ok(ironOreQty >= 1);
});

test('ObjectPool recycles instances without growing leaked active count', () => {
  let allocations = 0;
  const pool = new ObjectPool(
    () => {
      allocations += 1;
      return { id: allocations, active: false };
    },
    (item) => {
      item.active = false;
    },
    4
  );

  assert.equal(allocations, 4);
  assert.equal(pool.freeCount, 4);

  const a = pool.acquire();
  const b = pool.acquire();
  assert.equal(pool.activeCount, 2);
  assert.equal(pool.freeCount, 2);

  pool.release(a);
  pool.release(b);
  assert.equal(pool.activeCount, 0);
  assert.equal(pool.freeCount, 4);
  assert.equal(allocations, 4);
});
