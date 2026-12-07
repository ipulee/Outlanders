import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/game/config/gameConfig.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SimulationClock } from '../src/game/core/SimulationClock.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { MovementSystem } from '../src/game/systems/MovementSystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';

test('MovementSystem normalizes diagonal input and moves at consistent speed', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  world.syncActiveWindow(true);

  const movement = new MovementSystem(state, grid, world, bus);
  const startX = state.player.x;
  const startY = state.player.y;

  // Raw diagonal (1, 1) must normalize so speed == PLAYER_SPEED
  movement.setMoveInput(1, 1);
  movement.update(1.0);

  const movedDist = Math.hypot(state.player.x - startX, state.player.y - startY);
  assert.ok(Math.abs(movedDist - GAME_CONFIG.PLAYER_SPEED) < 0.5);
  assert.equal(state.player.facing, 'se');
  assert.equal(state.player.state, 'MOVE');
});

test('MovementSystem circular foot collider prevents overlapping solid obstacles and slides around them', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const movement = new MovementSystem(state, grid, world, bus);

  // Place a solid obstacle slightly offset ahead of player
  const obs = {
    id: 'test_tree',
    x: state.player.x + 28,
    y: state.player.y + 8,
    radius: 18,
    solid: true,
    actionType: 'chop',
  };
  grid.insert(obs);

  movement.setMoveInput(1, 0);
  for (let i = 0; i < 15; i += 1) {
    movement.update(1 / 30);
  }

  const dist = Math.hypot(state.player.x - obs.x, state.player.y - obs.y);
  assert.ok(dist >= state.player.radius + obs.radius - 0.01);
  assert.ok(state.player.nearbyTarget !== null);
  assert.equal(state.player.nearbyTarget.id, 'test_tree');
});

test('MovementSystem dodge roll consumes stamina, enforces cooldown, and regenerates stamina', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const movement = new MovementSystem(state, grid, world, bus);

  movement.setMoveInput(0, 1);
  const firstDodge = movement.triggerDodge();
  assert.equal(firstDodge.ok, true);
  assert.equal(
    state.player.stamina,
    GAME_CONFIG.PLAYER_MAX_STAMINA - GAME_CONFIG.DODGE_STAMINA_COST
  );

  // Immediate second dodge fails due to cooldown
  const secondDodge = movement.triggerDodge();
  assert.equal(secondDodge.ok, false);
  assert.equal(secondDodge.reason, 'COOLDOWN');

  // Advance simulation past dodge duration and cooldown
  movement.setMoveInput(0, 0);
  for (let i = 0; i < 45; i += 1) {
    movement.update(1 / 30);
  }
  assert.equal(state.player.dodgeCooldownMs, 0);
  assert.ok(state.player.stamina > GAME_CONFIG.PLAYER_MAX_STAMINA - GAME_CONFIG.DODGE_STAMINA_COST);
});

test('MovementSystem tracks prevX/prevY and SimulationClock.getAlpha interpolates sub-step frames cleanly', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  world.syncActiveWindow(true);
  const movement = new MovementSystem(state, grid, world, bus);
  const clock = new SimulationClock(1000 / 30, 100);

  movement.setMoveInput(1, 0);
  // First 34ms triggers 1 simulation step, leaving small remainder
  const steps = clock.advance(34, (dtSec) => {
    state.player.prevX = state.player.x;
    state.player.prevY = state.player.y;
    movement.update(dtSec);
  });
  assert.equal(steps, 1);
  assert.ok(state.player.x > state.player.prevX);

  // Next 16.67ms frame (60Hz) does not trigger a step, alpha advances smoothly
  const subSteps = clock.advance(16.67, () => {});
  assert.equal(subSteps, 0);
  const alpha = clock.getAlpha();
  assert.ok(alpha > 0.45 && alpha < 0.6, `Expected alpha ~0.52, got ${alpha}`);

  const renderX = state.player.prevX + (state.player.x - state.player.prevX) * alpha;
  assert.ok(renderX > state.player.prevX && renderX < state.player.x);

  // returnToBase resets prevX/prevY to base coordinates so interpolation doesn't streak
  movement.returnToBase();
  assert.equal(state.player.prevX, state.player.x);
  assert.equal(state.player.prevY, state.player.y);
});

