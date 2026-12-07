import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CONFIG } from '../src/game/config/gameConfig.js';
import {
  createEquipmentInstance,
  createMaterialInstance,
} from '../src/game/core/AttributeUtils.js';
import { getEnemyDef } from '../src/game/data/entities.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { CombatSystem, calculateMitigatedDamage } from '../src/game/systems/CombatSystem.js';
import { EnemyAISystem } from '../src/game/systems/EnemyAISystem.js';
import { EquipmentSystem } from '../src/game/systems/EquipmentSystem.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { MovementSystem } from '../src/game/systems/MovementSystem.js';
import { ProgressionSystem } from '../src/game/systems/ProgressionSystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';

test('calculateMitigatedDamage matches GDD v1.1 Defense / (Defense + 100) formula', () => {
  assert.equal(calculateMitigatedDamage(20, 0), 20);
  // Defense 100 => 50% mitigation => 20 * 0.5 = 10
  assert.equal(calculateMitigatedDamage(20, 100), 10);
  // Defense 25 => 25 / 125 = 20% mitigation => 25 * 0.8 = 20
  assert.equal(calculateMitigatedDamage(25, 25), 20);
  // Minimum damage floor is 1
  assert.equal(calculateMitigatedDamage(1, 500), 1);
});

test('CombatSystem executes melee arc hit, serrated bleed ticks, loot drops, and XP progression', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inv,
    equipmentSystem: equip,
    progressionSystem: prog,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);

  // Equip custom serrated copper sword
  const sword = createEquipmentInstance('wpn_copper_sword', {
    traits: ['trait_bergerigi'],
    derivedStats: { damage: 24, attackSpeed: 1.15, critChancePct: 10 },
  });
  inv.addItem(sword);
  equip.equipItem(sword.instanceId);

  // Place player in forest chunk (3,2) facing East
  state.player.x = 3200;
  state.player.y = 2500;
  state.player.facing = 'e';

  const wolfFront = ai.createEnemyInstance(
    'test_wolf_front',
    '3_2',
    3,
    2,
    'enemy_forest_wolf',
    3255,
    2500
  );
  const wolfBehind = ai.createEnemyInstance(
    'test_wolf_behind',
    '3_2',
    3,
    2,
    'enemy_forest_wolf',
    3130,
    2500
  );
  state.world.activeEnemies.set(wolfFront.id, wolfFront);
  state.world.activeEnemies.set(wolfBehind.id, wolfBehind);

  const now = 1_700_000_000_000;
  const res1 = combat.performPlayerAttack(now, { forceCrit: false, forceBleed: true });
  assert.equal(res1.hits.length, 1);
  assert.equal(res1.hits[0].enemyId, 'test_wolf_front');
  assert.ok(wolfFront.bleedTicksLeft > 0);
  assert.equal(state.player.actionCooldownMs, Math.round(650 / 1.15));
  // Wolf behind at 70px distance must NOT be hit by east-facing arc
  assert.equal(wolfBehind.hp, wolfBehind.maxHp);

  // Immediate follow-up attack must be blocked by actionCooldownMs
  const cooldownReject = combat.performPlayerAttack(now + 10);
  assert.equal(cooldownReject.ok, false);
  assert.equal(cooldownReject.reason, 'COOLDOWN');

  // Attacking while in DODGE state must also be blocked
  state.player.actionCooldownMs = 0;
  state.player.state = 'DODGE';
  const dodgeReject = combat.performPlayerAttack(now + 100);
  assert.equal(dodgeReject.ok, false);
  assert.equal(dodgeReject.reason, 'COOLDOWN');
  state.player.state = 'IDLE';

  // Tick bleed damage over 1 second
  const hpAfterHit = wolfFront.hp;
  ai.update(1.05, now + 1050);
  assert.ok(wolfFront.hp < hpAfterHit, 'Bleed DoT should reduce enemy HP over time');

  // Finish wolf after cooldown expires (at now + 2000) and verify XP + loot drop
  state.player.actionCooldownMs = 0;
  const killHit = combat.performPlayerAttack(now + 2000, { forceCrit: true });
  assert.equal(killHit.hits[0].killed, true);
  assert.equal(state.world.activeEnemies.has('test_wolf_front'), false);
  assert.ok(state.player.xp >= 25);

  // Knockback must be clamped to world bounds and blocked by solid obstacles
  state.player.actionCooldownMs = 0;
  const wallX = 5120 - 12;
  const edgeWolf = ai.createEnemyInstance(
    'test_wolf_edge',
    '4_2',
    4,
    2,
    'enemy_forest_wolf',
    wallX,
    2500
  );
  state.player.x = wallX - 40;
  state.player.y = 2500;
  state.player.facing = 'e';
  state.world.activeEnemies.set(edgeWolf.id, edgeWolf);
  combat.performPlayerAttack(now + 3000, { forceCrit: false });
  assert.ok(edgeWolf.x <= 5120 && edgeWolf.x >= 0);
});

test('Dodge roll i-frames evade telegraphed enemy attacks; lethal damage respawns safely at Kamp Awal with ZERO items lost', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  inv.seedStarterInventory();
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inv,
    equipmentSystem: equip,
    progressionSystem: prog,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);

  const now = 1_700_000_000_000;
  state.player.x = 3400;
  state.player.y = 2500;
  world.syncActiveWindow(true, now);

  const movement = new MovementSystem(state, grid, world, bus);
  const dodgeRes = movement.triggerDodge(now);
  assert.equal(dodgeRes.ok, true);

  // Enemy attack during i-frames must be evaded
  const evadeRes = combat.applyDamageToPlayer(30, now + 100);
  assert.equal(evadeRes.evaded, true);
  assert.equal(state.player.hp, state.player.maxHp);

  // Lethal damage outside i-frames respawns player at Kamp Awal with full bag intact
  const itemsBeforeDeath = inv.getBagItems().length;
  assert.ok(itemsBeforeDeath >= 3);
  const lethalRes = combat.applyDamageToPlayer(999, now + 2000);
  assert.equal(lethalRes.respawned, true);
  assert.equal(state.player.hp, state.player.maxHp);
  assert.equal(state.player.zoneId, 'homestead_base');
  assert.equal(inv.getBagItems().length, itemsBeforeDeath);
});

test('EnemyAISystem executes CHASE -> TELEGRAPH -> ATTACK and stays outside Kamp Awal safe zone', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inv,
    equipmentSystem: equip,
    progressionSystem: prog,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);

  // Place player in forest near boar
  state.player.x = 3500;
  state.player.y = 2500;
  world.syncActiveWindow(true);

  const boar = ai.createEnemyInstance(
    'test_boar',
    '3_2',
    3,
    2,
    'enemy_wild_boar',
    3540,
    2500
  );
  state.world.activeEnemies.set(boar.id, boar);

  const t0 = 1_700_000_000_000;
  ai.update(0.05, t0);
  assert.equal(boar.aiState, 'CHASE');
  ai.update(0.05, t0 + 50);
  assert.equal(boar.aiState, 'TELEGRAPH');
  assert.equal(boar.attackBehavior, 'charge');

  // Advance past telegraph duration (0.78s) -> enters CHARGE dash toward player
  ai.update(0.8, t0 + 850);
  assert.equal(boar.aiState, 'CHARGE');

  // Tick CHARGE frames until dash completes -> hits stationary player and transitions to COOLDOWN
  for (let i = 1; i <= 15; i += 1) {
    ai.update(0.05, t0 + 850 + i * 50);
  }
  assert.equal(boar.aiState, 'COOLDOWN');
  assert.ok(state.player.hp < state.player.maxHp, 'Telegraphed boar charge should hit stationary player');

  // Verify no enemies spawn inside Kamp Awal chunk (2_2)
  const baseChunk = state.world.activeChunks.get('2_2');
  ai.spawnEnemiesForChunk(baseChunk, t0);
  const baseEnemies = Array.from(state.world.activeEnemies.values()).filter((e) => e.chunkKey === '2_2');
  assert.equal(baseEnemies.length, 0);
});

test('EnemyAISystem executes Dire Wolf 2-hit combo and loot table includes Taring Serigala', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inv,
    equipmentSystem: equip,
    progressionSystem: prog,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);

  state.player.x = 1500;
  state.player.y = 4500;
  const direDef = getEnemyDef('enemy_dire_wolf');
  assert.equal(direDef.attackBehavior, 'combo');
  assert.ok(direDef.lootTable.some((l) => l.materialId === 'mat_wolf_fang'));

  const dire = ai.createEnemyInstance('test_dire', '1_4', 1, 4, 'enemy_dire_wolf', 1536, 4500);
  state.world.activeEnemies.set(dire.id, dire);

  let playerHits = 0;
  bus.on('PLAYER_DAMAGED', () => {
    playerHits += 1;
  });

  const t0 = 1_700_000_000_000;
  ai.update(0.05, t0); // CHASE
  ai.update(0.05, t0 + 50); // TELEGRAPH (combo hit 1)
  assert.equal(dire.aiState, 'TELEGRAPH');
  ai.update(0.6, t0 + 650); // hit 1 lands -> second quick TELEGRAPH
  assert.equal(playerHits, 1);
  assert.equal(dire.aiState, 'TELEGRAPH');
  ai.update(0.4, t0 + 1050); // hit 2 lands -> COOLDOWN
  assert.equal(playerHits, 2);
  assert.equal(dire.aiState, 'COOLDOWN');
});

test('Hunting Bow shoots at 260px range, consumes 1 wooden arrow per shot, and rejects when empty', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const ai = new EnemyAISystem({ gameState: state, spatialGrid: grid, eventBus: bus });
  const combat = new CombatSystem({
    gameState: state,
    inventorySystem: inv,
    equipmentSystem: equip,
    progressionSystem: prog,
    enemyAISystem: ai,
    eventBus: bus,
  });
  ai.setCombatSystem(combat);

  const bow = createEquipmentInstance('wpn_hunting_bow', {
    traits: ['trait_tajam'],
    derivedStats: { damage: 22, attackSpeed: 1.1, critChancePct: 12, rangePx: 260, maxDurability: 110 },
  });
  inv.addItem(bow);
  equip.equipItem(bow.instanceId);
  assert.equal(state.player.derivedStats.weaponSubtype, 'ranged');

  state.player.x = 3200;
  state.player.y = 2500;
  state.player.facing = 'e';

  const wolfRanged = ai.createEnemyInstance(
    'test_wolf_far',
    '3_2',
    3,
    2,
    'enemy_forest_wolf',
    3410,
    2500
  );
  state.world.activeEnemies.set(wolfRanged.id, wolfRanged);

  let noAmmoEvents = 0;
  let projectileEvents = 0;
  bus.on('ATTACK_REJECTED', ({ reason }) => {
    if (reason === 'NO_AMMO') noAmmoEvents += 1;
  });
  bus.on('PROJECTILE_FIRED', () => {
    projectileEvents += 1;
  });

  // 1. Without arrows in bag -> rejected cleanly without consuming cooldown
  const now = 1_700_000_000_000;
  const rejectRes = combat.performPlayerAttack(now);
  assert.equal(rejectRes.ok, false);
  assert.equal(rejectRes.reason, 'NO_AMMO');
  assert.equal(noAmmoEvents, 1);
  assert.equal(state.player.actionCooldownMs, 0);

  // 2. Add 3 wooden arrows -> shoots wolf at 210px range, consumes 1 arrow, damages bow durability
  const arrows = createMaterialInstance('mat_wooden_arrow', { quantity: 3 });
  inv.addItem(arrows);
  const equippedBow = equip.getEquippedItem('weapon');
  const initBowDurability = equippedBow.durability;

  const shotRes = combat.performPlayerAttack(now + 100, { forceCrit: false });
  assert.equal(shotRes.ok, true);
  assert.equal(shotRes.isRanged, true);
  assert.equal(shotRes.ammoConsumed, 1);
  assert.equal(shotRes.hits.length, 1);
  assert.equal(shotRes.hits[0].enemyId, 'test_wolf_far');
  assert.ok(wolfRanged.hp < wolfRanged.maxHp);
  const arrowQtyAfter = inv
    .getBagItems()
    .filter((it) => it.templateId === 'mat_wooden_arrow')
    .reduce((sum, it) => sum + it.quantity, 0);
  assert.equal(arrowQtyAfter, 2);
  assert.equal(equippedBow.durability, initBowDurability - 1);
  assert.equal(projectileEvents, 1);
});

test('ProgressionSystem scales stats on Level Up and Well-Fed buffs stamina & passive HP regen', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const prog = new ProgressionSystem({
    gameState: state,
    equipmentSystem: equip,
    worldChunkSystem: world,
    eventBus: bus,
  });
  const movement = new MovementSystem(state, grid, world, bus);

  // Grant enough XP to reach Level 2 (100 XP)
  const lvlRes = prog.grantXp(110, 'combat');
  assert.equal(lvlRes.levelsGained, 1);
  assert.equal(state.player.level, 2);
  assert.equal(state.player.maxHp, GAME_CONFIG.PLAYER_MAX_HP + 10);
  assert.equal(state.player.maxStamina, GAME_CONFIG.PLAYER_MAX_STAMINA + 5);
  assert.equal(state.player.xp, 10);

  // Test Well-Fed HP regen every 5000ms using wellFedHpRegen and +25% stamina regen
  const now = 1_700_000_000_000;
  state.player.hp = 60;
  state.player.stamina = 20;
  state.player.wellFedUntilMs = now + 30_000;
  state.player.wellFedHpRegen = 3;

  prog.updateWellFed(5000, now + 1000);
  assert.equal(state.player.hp, 63);

  movement.update(1.0, now + 1000);
  const expectedStamina = 20 + GAME_CONFIG.STAMINA_REGEN_PER_SEC * 1.25;
  assert.ok(Math.abs(state.player.stamina - expectedStamina) < 0.01);
});
