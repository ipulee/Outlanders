import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GAME_CONFIG } from '../src/game/config/gameConfig.js';
import { createMaterialInstance } from '../src/game/core/AttributeUtils.js';
import { CommandDispatcher } from '../src/game/core/CommandDispatcher.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { ObjectPool } from '../src/game/rendering/ObjectPool.js';
import { EnemyAISystem } from '../src/game/systems/EnemyAISystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';
import { UIManager } from '../src/game/ui/UIManager.js';

function createMockElement(tagName = 'div') {
  const classes = new Set();
  const listeners = new Map();
  const childCache = new Map();
  let innerHtmlWrites = 0;
  let innerHtmlValue = '';

  const el = {
    tagName,
    style: {},
    dataset: {},
    title: '',
    textContent: '',
    attributes: {},
    classList: {
      add(...tokens) {
        for (const t of tokens) classes.add(t);
      },
      remove(...tokens) {
        for (const t of tokens) classes.delete(t);
      },
      toggle(token, force) {
        if (force === undefined) {
          if (classes.has(token)) classes.delete(token);
          else classes.add(token);
        } else if (force) {
          classes.add(token);
        } else {
          classes.delete(token);
        }
      },
      contains(token) {
        return classes.has(token);
      },
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx !== -1) list.splice(idx, 1);
    },
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getContext() {
      return {
        clearRect() {},
        fillRect() {},
        beginPath() {},
        arc() {},
        fill() {},
        fillStyle: '#000',
      };
    },
    querySelector(sel) {
      if (!childCache.has(sel)) {
        childCache.set(sel, createMockElement('span'));
      }
      return childCache.get(sel);
    },
    querySelectorAll() {
      return [];
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 100, height: 100 };
    },
    get innerHTML() {
      return innerHtmlValue;
    },
    set innerHTML(val) {
      innerHtmlWrites += 1;
      innerHtmlValue = String(val);
    },
    get _innerHtmlWrites() {
      return innerHtmlWrites;
    },
  };
  return el;
}

test('ObjectPool stays strictly bounded with zero leaks across 100 chunk and 200 FX cycles', () => {
  let groundAllocations = 0;
  const groundPool = new ObjectPool(
    () => {
      groundAllocations += 1;
      return { id: groundAllocations, visible: false };
    },
    (slot) => {
      slot.visible = false;
    },
    9
  );

  // Simulate 100 chunk window slides (releasing 3, acquiring 3)
  const activeGround = [];
  for (let i = 0; i < 9; i += 1) activeGround.push(groundPool.acquire());
  for (let cycle = 0; cycle < 100; cycle += 1) {
    for (let j = 0; j < 3; j += 1) {
      groundPool.release(activeGround.shift());
    }
    for (let j = 0; j < 3; j += 1) {
      activeGround.push(groundPool.acquire());
    }
    assert.equal(groundPool.activeCount, 9);
    assert.equal(groundPool.freeCount, 0);
  }
  assert.equal(groundAllocations, 9);

  // Simulate 200 transient FX/enemy bursts capped at <= 16 concurrent
  let fxAllocations = 0;
  const fxPool = new ObjectPool(
    () => {
      fxAllocations += 1;
      return { id: fxAllocations, active: false };
    },
    (fx) => {
      fx.active = false;
    },
    16
  );

  for (let burst = 0; burst < 200; burst += 1) {
    const batch = [];
    for (let k = 0; k < 8; k += 1) {
      const item = fxPool.acquire();
      item.active = true;
      batch.push(item);
    }
    for (const item of batch) {
      fxPool.release(item);
    }
  }
  assert.equal(fxAllocations, 16);
  assert.equal(fxPool.activeCount, 0);
  assert.equal(fxPool.freeCount, 16);
});

test('WorldChunkSystem maintains <= 9 active chunks and bounded SpatialGrid across full 5x5 world traversal', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);

  world.syncActiveWindow(true);
  assert.equal(state.world.activeChunks.size, 9);

  for (let cy = 0; cy < GAME_CONFIG.WORLD_CHUNKS_Y; cy += 1) {
    for (let cx = 0; cx < GAME_CONFIG.WORLD_CHUNKS_X; cx += 1) {
      state.player.x = cx * GAME_CONFIG.CHUNK_PIXEL_SIZE + 512;
      state.player.y = cy * GAME_CONFIG.CHUNK_PIXEL_SIZE + 512;
      world.syncActiveWindow(false);
      assert.ok(
        state.world.activeChunks.size <= 9,
        `Active chunks exceeded 9 at (${cx},${cy}): ${state.world.activeChunks.size}`
      );
      assert.ok(
        grid._itemCells.size < 450,
        `SpatialGrid leaked entities at (${cx},${cy}): ${grid._itemCells.size}`
      );
    }
  }
});

test('EnemyAISystem runs 120 simulation ticks (30 FPS x 4s) cleanly without unbounded enemy growth', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });

  world.syncActiveWindow(true);
  ai.syncInitialChunks(state.world.activeChunks);

  // Move to forest edge chunk (3,2) so enemies are spawned and active
  state.player.x = 3 * GAME_CONFIG.CHUNK_PIXEL_SIZE + 256;
  state.player.y = 2 * GAME_CONFIG.CHUNK_PIXEL_SIZE + 256;
  world.syncActiveWindow(false);

  const now0 = Date.now();
  for (let frame = 0; frame < 120; frame += 1) {
    ai.update(1 / 30, now0 + frame * 33);
  }

  assert.ok(state.world.activeEnemies.size <= 27);
  for (const enemy of state.world.activeEnemies.values()) {
    assert.equal(Number.isFinite(enemy.x), true);
    assert.equal(Number.isFinite(enemy.y), true);
  }
});

test('UIManager & HudView prevent 30 FPS DOM/SVG thrashing during Well-Fed buff', () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const state = createInitialGameState();
    const bus = new EventBus();
    const dispatcher = new CommandDispatcher();
    const inventorySystem = new InventorySystem(state, bus);
    inventorySystem.addItem(createMaterialInstance('mat_berry', { quantity: 5 }));

    const root = createMockElement('div');
    const stubSystem = {
      isOpen: () => false,
    };

    const ui = new UIManager({
      overlayRoot: root,
      dispatcher,
      eventBus: bus,
      inventorySystem,
      craftingSystem: { ...stubSystem, getRecipes: () => [] },
      equipmentSystem: { ...stubSystem },
      baseBuildingSystem: { ...stubSystem },
      getState: () => state,
    });

    let updateHudCalls = 0;
    const origUpdateHud = ui.hud.updateHud.bind(ui.hud);
    ui.hud.updateHud = (...args) => {
      updateHudCalls += 1;
      return origUpdateHud(...args);
    };

    // Activate Well-Fed buff for 20 seconds
    state.player.wellFedUntilMs = Date.now() + 20000;
    state.uiFlags.hudDirty = true;

    // Simulate 30 consecutive frames in the same wall-clock window
    for (let i = 0; i < 30; i += 1) {
      ui.flushDirty(state);
    }

    // Must not re-render HUD 30 times when hudDirty is false and countdown second hasn't changed
    assert.ok(
      updateHudCalls <= 2,
      `Expected <= 2 HUD updates within same second, got ${updateHudCalls}`
    );

    // Verify quick slot 1 SVG icon was written only once
    const btnQuick1 = root.querySelector('#btn-quick-1');
    const iconEl = btnQuick1.querySelector('.quick-slot-icon');
    assert.equal(iconEl._innerHtmlWrites, 1);

    ui.destroy();
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Atlas dimensions and Redmi 10 target FPS configuration stay within mobile budget', () => {
  assert.equal(GAME_CONFIG.TARGET_FPS, 30);
  assert.ok(GAME_CONFIG.MOBILE_DPR_CAP <= 1.5);
  assert.equal(GAME_CONFIG.CHUNK_PIXEL_SIZE, 1024);

  const atlasSrc = fs.readFileSync('src/game/rendering/AtlasBuilder.js', 'utf8');
  assert.match(atlasSrc, /createCanvas\('atlas_world',\s*1024,\s*512\)/);
  assert.match(atlasSrc, /createCanvas\('atlas_actors',\s*512,\s*256\)/);
});
