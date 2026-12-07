import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/game/config/gameConfig.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { ObjectPool } from '../src/game/rendering/ObjectPool.js';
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
