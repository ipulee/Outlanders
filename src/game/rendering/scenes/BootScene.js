import Phaser from 'phaser';
import { buildGameAtlases } from '../AtlasBuilder.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  create() {
    buildGameAtlases(this);
    this.scene.start('WorldScene');
  }
}
