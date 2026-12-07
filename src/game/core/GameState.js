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
      wellFedUntilMs: 0,
      currentChunkX: GAME_CONFIG.BASE_CHUNK_X,
      currentChunkY: GAME_CONFIG.BASE_CHUNK_Y,
      zoneId: 'homestead_base',
      nearbyTarget: null,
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
      chunkDeltas: new Map(), // future Stage 4+ depleted nodes
    },
    settings: {
      targetFps: GAME_CONFIG.TARGET_FPS,
      joystickMode: 'fixed', // 'fixed' | 'dynamic'
    },
    uiFlags: {
      hudDirty: true,
      minimapDirty: true,
    },
  };
}
