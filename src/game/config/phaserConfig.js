import Phaser from 'phaser';
import { GAME_CONFIG } from './gameConfig.js';

export function resolveDevicePixelRatio() {
  const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const cap = isTouchDevice ? GAME_CONFIG.MOBILE_DPR_CAP : GAME_CONFIG.DESKTOP_DPR_CAP;
  return Math.min(rawDpr, cap);
}

export function createPhaserConfig({ parent, scenes, targetFps = GAME_CONFIG.TARGET_FPS }) {
  return {
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#1b261d',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: typeof window !== 'undefined' ? window.innerWidth : 960,
      height: typeof window !== 'undefined' ? window.innerHeight : 540,
    },
    fps: {
      target: targetFps,
      forceSetTimeOut: false,
      smoothStep: true,
    },
    render: {
      antialias: false,
      roundPixels: true,
      pixelArt: false,
      stencil: false,
      powerPreference: 'default',
      batchSize: 2048,
    },
    input: {
      activePointers: 3,
      touch: {
        capture: false,
      },
    },
    scene: scenes,
  };
}
