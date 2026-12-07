import { GAME_CONFIG } from '../config/gameConfig.js';

export function createInitialGameState() {
  const spawnX =
    GAME_CONFIG.BASE_CHUNK_X * GAME_CONFIG.CHUNK_PIXEL_SIZE +
    GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
  const spawnY =
    GAME_CONFIG.BASE_CHUNK_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE +
    GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;

  return {
    player: {
      id: 'active_player',
      x: spawnX,
      y: spawnY,
      prevX: spawnX,
      prevY: spawnY,
      vx: 0,
      vy: 0,
      radius: GAME_CONFIG.PLAYER_RADIUS,
      facing: 's',
      state: 'IDLE', // IDLE | MOVE | DODGE | ACTION
      hp: GAME_CONFIG.PLAYER_MAX_HP,
      maxHp: GAME_CONFIG.PLAYER_MAX_HP,
      stamina: GAME_CONFIG.PLAYER_MAX_STAMINA,
      maxStamina: GAME_CONFIG.PLAYER_MAX_STAMINA,
      dodgeTimerMs: 0,
      dodgeCooldownMs: 0,
      dodgeDirX: 0,
      dodgeDirY: 1,
      actionTimerMs: 0,
      actionCooldownMs: 0,
      invulnerableUntilMs: 0,
      wellFedUntilMs: 0,
      wellFedTickAccumMs: 0,
      wellFedHpRegen: 2,
      wellFedStaminaPct: 20,
      level: 1,
      xp: 0,
      xpToNext: 100,
      currentChunkX: GAME_CONFIG.BASE_CHUNK_X,
      currentChunkY: GAME_CONFIG.BASE_CHUNK_Y,
      zoneId: 'homestead_base',
      nearbyTarget: null,
      nearbyEnemy: null,
      nearbyStructure: null,
      lockedTargetEnemyId: null,
      autoApproachTarget: null,
      craftLevel: 0,
      equipment: {
        weapon: null,
        tool_axe: null,
        tool_pickaxe: null,
        head: null,
        chest: null,
        feet: null,
        backpack: null,
      },
      derivedStats: {
        attackDamage: 5,
        attackSpeed: 1.0,
        critChancePct: 2,
        defense: 0,
        bonusMaxHp: 0,
        moveSpeedBonusPct: 0,
        moveSpeedMultiplier: 1.0,
        extraSlots: 0,
      },
    },
    inventory: {
      capacity: 20,
      items: [],
      sortMode: 'category', // category | name | quality
      filterTab: 'all', // all | material | gear | consumable
    },
    input: {
      moveX: 0,
      moveY: 0,
      magnitude: 0,
    },
    world: {
      seed: GAME_CONFIG.WORLD_SEED,
      chunkSizePx: GAME_CONFIG.CHUNK_PIXEL_SIZE,
      activeChunks: new Map(), // chunkKey -> chunkData
      chunkDeltas: new Map(), // chunkKey -> { chunkKey, zoneId, cx, cy, depletedNodes: { [propId]: { respawnAt } } }
      activeEnemies: new Map(), // enemyId -> enemy instance
    },
    base: {
      structures: new Map(), // structureId -> structure record
      buildMode: {
        active: false,
        selectedBuildingId: 'bld_wooden_floor',
        cursorTileX: 40,
        cursorTileY: 40,
        isValid: false,
        invalidReason: null,
      },
    },
    settings: {
      targetFps: GAME_CONFIG.TARGET_FPS,
      joystickMode: 'fixed', // 'fixed' | 'dynamic'
    },
    uiFlags: {
      hudDirty: true,
      minimapDirty: true,
      inventoryDirty: true,
      buildDirty: true,
      floatingNodeMenu: null,
    },
    dirtyStores: {
      player: false,
      inventory: false,
      worldChunks: new Set(),
      baseStructures: false,
      settings: false,
    },
  };
}
