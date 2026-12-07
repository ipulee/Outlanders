import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { createMaterialInstance } from '../src/game/core/AttributeUtils.js';
import { CombatSystem } from '../src/game/systems/CombatSystem.js';
import { EnemyAISystem } from '../src/game/systems/EnemyAISystem.js';
import { EquipmentSystem } from '../src/game/systems/EquipmentSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { MovementSystem } from '../src/game/systems/MovementSystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';

function createBaseHarness() {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  world.syncActiveWindow(true);
  const movement = new MovementSystem(state, grid, world, bus);
  const inventory = new InventorySystem(state, bus);
  const equipment = new EquipmentSystem(state, inventory, bus);
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inventory,
    equipmentSystem: equipment,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);
  return { state, bus, grid, world, movement, inventory, equipment, ai, combat };
}

test('MovementSystem auto-approach walks toward distant target, emits AUTO_APPROACH_ARRIVED, and cancels on joystick/dodge', () => {
  const { state, bus, movement } = createBaseHarness();
  const arrivals = [];
  bus.on('AUTO_APPROACH_ARRIVED', (payload) => arrivals.push(payload));

  const targetX = state.player.x + 160;
  const targetY = state.player.y;
  movement.setAutoApproachTarget({
    kind: 'structure',
    id: 'str_chest_1',
    category: 'storage',
    x: targetX,
    y: targetY,
    reachPx: 74,
  });

  // Step simulation up to 2 seconds at 30 FPS
  const now0 = Date.now();
  for (let i = 0; i < 60 && arrivals.length === 0; i += 1) {
    movement.update(1 / 30, now0 + i * 33);
  }

  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].target.id, 'str_chest_1');
  assert.equal(state.player.autoApproachTarget, null);
  assert.ok(Math.hypot(targetX - state.player.x, targetY - state.player.y) <= 75);

  // Cancel via joystick input
  movement.setAutoApproachTarget({ kind: 'node', id: 'p1', x: state.player.x + 200, y: state.player.y, reachPx: 72 });
  assert.ok(state.player.autoApproachTarget);
  movement.setMoveInput(0.8, 0);
  assert.equal(state.player.autoApproachTarget, null);
  movement.setMoveInput(0, 0);

  // Cancel via dodge
  movement.setAutoApproachTarget({ kind: 'node', id: 'p2', x: state.player.x + 200, y: state.player.y, reachPx: 72 });
  assert.ok(state.player.autoApproachTarget);
  const dodgeRes = movement.triggerDodge(now0 + 3000);
  assert.equal(dodgeRes.ok, true);
  assert.equal(state.player.autoApproachTarget, null);
});

test('CombatSystem prioritizes lockedTargetEnemyId for facing, melee hit, and ranged bow shot, and resets on kill or unload', () => {
  const { state, bus, inventory, equipment, ai, combat } = createBaseHarness();
  const p = state.player;
  p.facing = 'e';

  // Enemy A is beyond close-contact cleave (58px east); Enemy B is behind (52px west)
  const enemyFront = {
    id: 'enemy_front',
    enemyTypeId: 'enemy_wolf',
    nameId: 'Serigala',
    chunkKey: '2_2',
    x: p.x + 58,
    y: p.y,
    spawnX: p.x + 58,
    spawnY: p.y,
    radius: 16,
    hp: 60,
    maxHp: 60,
    damage: 8,
    defense: 0,
    xpReward: 10,
    aiState: 'IDLE',
    hitFlashMs: 0,
    bleedTicksLeft: 0,
  };
  const enemyLocked = {
    id: 'enemy_locked',
    enemyTypeId: 'enemy_wolf',
    nameId: 'Serigala Terkunci',
    chunkKey: '3_2',
    x: p.x - 52,
    y: p.y,
    spawnX: p.x - 52,
    spawnY: p.y,
    radius: 16,
    hp: 25,
    maxHp: 60,
    damage: 8,
    defense: 0,
    xpReward: 10,
    aiState: 'IDLE',
    hitFlashMs: 0,
    bleedTicksLeft: 0,
  };
  state.world.activeEnemies.set(enemyFront.id, enemyFront);
  state.world.activeEnemies.set(enemyLocked.id, enemyLocked);

  // Lock onto enemy behind player
  p.lockedTargetEnemyId = enemyLocked.id;
  p.derivedStats.attackDamage = 35;

  const meleeRes = combat.performPlayerAttack(Date.now(), { bypassCooldown: true });
  assert.equal(meleeRes.ok, true);
  assert.equal(p.facing, 'w');
  assert.equal(enemyFront.hp, 60);
  assert.equal(enemyLocked.hp, 0);
  // Reset automatically upon death
  assert.equal(p.lockedTargetEnemyId, null);

  // Ranged bow test: lock onto distant enemy to the north while facing south
  const northTargetY = p.y - 180;
  const enemyNorth = {
    id: 'enemy_north',
    enemyTypeId: 'enemy_boar',
    nameId: 'Babi Hutan',
    chunkKey: '3_2',
    x: p.x,
    y: northTargetY,
    spawnX: p.x,
    spawnY: northTargetY,
    radius: 18,
    hp: 90,
    maxHp: 90,
    damage: 10,
    defense: 0,
    xpReward: 15,
    aiState: 'IDLE',
    hitFlashMs: 0,
    bleedTicksLeft: 0,
  };
  state.world.activeEnemies.set(enemyNorth.id, enemyNorth);

  const bowItem = {
    instanceId: 'bow_test_1',
    templateId: 'wpn_hunting_bow',
    nameId: 'Busur Berburu',
    itemType: 'equipment',
    category: 'weapon',
    equipSlot: 'weapon',
    weaponSubtype: 'ranged',
    rangePx: 260,
    containerId: 'player_bag',
    slotIndex: 0,
    quantity: 1,
    stackMax: 1,
    durability: 40,
    maxDurability: 40,
    derivedStats: { attackDamage: 16, attackSpeed: 1.0, rangePx: 260 },
    attributes: {},
    traits: [],
  };
  state.inventory.items.push(bowItem);
  equipment.equipItem(bowItem.instanceId);

  const arrowStack = createMaterialInstance('mat_flint', { quantity: 5 });
  arrowStack.instanceId = 'ammo_test_1';
  arrowStack.templateId = 'ammo_stone_arrow';
  arrowStack.nameId = 'Anak Panah Batu';
  arrowStack.category = 'ammo';
  arrowStack.tags = ['arrow'];
  arrowStack.ammoStats = { bonusDamage: 6 };
  inventory.addItem(arrowStack);

  p.facing = 's';
  p.lockedTargetEnemyId = enemyNorth.id;

  const trails = [];
  bus.on('PROJECTILE_FIRED', (payload) => trails.push(payload));

  const rangedRes = combat.performPlayerAttack(Date.now(), { bypassCooldown: true });
  assert.equal(rangedRes.ok, true);
  assert.equal(p.facing, 'n');
  assert.equal(trails.length, 1);
  assert.equal(trails[0].toX, enemyNorth.x);
  assert.equal(trails[0].toY, northTargetY);
  assert.ok(enemyNorth.hp < 90);

  // Reset lockedTargetEnemyId when chunk unloads
  ai.syncWithChunkDiff({ loaded: [], unloaded: [{ key: '3_2' }] });
  assert.equal(p.lockedTargetEnemyId, null);
});

test('floatingNodeMenu closes automatically when player moves > 118px away or node is removed', () => {
  const { state, movement } = createBaseHarness();
  const baseChunk = state.world.activeChunks.get('2_2');
  const tree = baseChunk.props.find((pr) => pr.kind === 'tree_pine');
  assert.ok(tree);

  state.player.x = tree.x;
  state.player.y = tree.y + 40;
  state.uiFlags.floatingNodeMenu = {
    propId: tree.id,
    chunkKey: '2_2',
    kind: tree.kind,
    title: 'Pohon Pinus',
    x: tree.x,
    y: tree.y,
    actions: [{ id: 'chop_trunk', labelId: 'Tebang Batang', isPrimary: true }],
  };

  movement.update(1 / 30, Date.now());
  assert.ok(state.uiFlags.floatingNodeMenu);

  // Move beyond 118px
  state.player.y = tree.y + 135;
  movement.update(1 / 30, Date.now());
  assert.equal(state.uiFlags.floatingNodeMenu, null);
});
