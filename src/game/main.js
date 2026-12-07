import Phaser from 'phaser';
import { GAME_CONFIG } from './config/gameConfig.js';
import { createPhaserConfig } from './config/phaserConfig.js';
import { CommandDispatcher } from './core/CommandDispatcher.js';
import { EventBus } from './core/EventBus.js';
import { createInitialGameState } from './core/GameState.js';
import { SimulationClock } from './core/SimulationClock.js';
import { SpatialGrid } from './core/SpatialGrid.js';
import { ChunkRenderer } from './rendering/ChunkRenderer.js';
import { EntityRenderer } from './rendering/EntityRenderer.js';
import { OcclusionSystem } from './rendering/OcclusionSystem.js';
import { BootScene } from './rendering/scenes/BootScene.js';
import { WorldScene } from './rendering/scenes/WorldScene.js';
import { MovementSystem } from './systems/MovementSystem.js';
import { WorldChunkSystem } from './systems/WorldChunkSystem.js';
import { UIManager } from './ui/UIManager.js';

export function bootstrapGame() {
  const gameContainer = document.getElementById('game-container');
  const overlayRoot = document.getElementById('ui-overlay');
  if (!gameContainer || !overlayRoot) {
    throw new Error('Container game atau overlay UI tidak ditemukan.');
  }

  const gameState = createInitialGameState();
  const eventBus = new EventBus();
  const dispatcher = new CommandDispatcher(eventBus);
  const spatialGrid = new SpatialGrid(128);
  const worldChunkSystem = new WorldChunkSystem(gameState, spatialGrid, eventBus);
  const movementSystem = new MovementSystem(
    gameState,
    spatialGrid,
    worldChunkSystem,
    eventBus
  );
  const simulationClock = new SimulationClock(
    GAME_CONFIG.FIXED_STEP_MS,
    GAME_CONFIG.MAX_FRAME_DELTA_MS
  );

  let phaserGame = null;

  dispatcher.register('SET_MOVE_INPUT', ({ moveX, moveY }) => {
    movementSystem.setMoveInput(moveX, moveY);
    return { ok: true };
  });

  dispatcher.register('TRIGGER_DODGE', () => movementSystem.triggerDodge());
  dispatcher.register('TRIGGER_ACTION', () => movementSystem.triggerPrimaryAction());
  dispatcher.register('RETURN_TO_BASE', () => movementSystem.returnToBase());

  dispatcher.register('SET_JOYSTICK_MODE', ({ mode }) => {
    gameState.settings.joystickMode = mode === 'dynamic' ? 'dynamic' : 'fixed';
    return { ok: true };
  });

  dispatcher.register('SET_TARGET_FPS', ({ fps }) => {
    const validFps = fps === 60 ? 60 : 30;
    gameState.settings.targetFps = validFps;
    if (phaserGame && phaserGame.loop) {
      phaserGame.loop.targetFps = validFps;
    }
    return { ok: true, fps: validFps };
  });

  const uiManager = new UIManager({
    overlayRoot,
    dispatcher,
    eventBus,
    getState: () => gameState,
  });

  const phaserConfig = createPhaserConfig({
    parent: gameContainer,
    scenes: [BootScene, WorldScene],
    targetFps: gameState.settings.targetFps,
  });

  phaserGame = new Phaser.Game(phaserConfig);
  phaserGame.registry.set('outlandRuntime', {
    gameState,
    eventBus,
    dispatcher,
    spatialGrid,
    worldChunkSystem,
    movementSystem,
    simulationClock,
    uiManager,
    ChunkRenderer,
    EntityRenderer,
    OcclusionSystem,
  });

  uiManager.flushDirty(gameState);

  return {
    gameState,
    dispatcher,
    phaserGame,
  };
}
