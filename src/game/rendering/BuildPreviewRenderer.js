import { GAME_CONFIG } from '../config/gameConfig.js';
import { getBuildingDef } from '../data/buildings.js';

export class BuildPreviewRenderer {
  constructor(scene) {
    this.scene = scene;

    this.tileBox = scene.add.rectangle(0, 0, GAME_CONFIG.TILE_SIZE, GAME_CONFIG.TILE_SIZE, 0x34d399, 0.22);
    this.tileBox.setStrokeStyle(2, 0x34d399, 0.9);
    this.tileBox.setDepth(9998);
    this.tileBox.setVisible(false);

    this.ghostSprite = scene.add.image(0, 0, 'atlas_world', 'bld_floor_wood');
    this.ghostSprite.setAlpha(0.65);
    this.ghostSprite.setDepth(9999);
    this.ghostSprite.setVisible(false);
  }

  sync(buildModeState) {
    if (!buildModeState || !buildModeState.active) {
      this.tileBox.setVisible(false);
      this.ghostSprite.setVisible(false);
      return;
    }

    const def = getBuildingDef(buildModeState.selectedBuildingId);
    const wx = buildModeState.cursorTileX * GAME_CONFIG.TILE_SIZE + GAME_CONFIG.TILE_SIZE * 0.5;
    const wy = buildModeState.cursorTileY * GAME_CONFIG.TILE_SIZE + GAME_CONFIG.TILE_SIZE * 0.5;
    const color = buildModeState.isValid ? 0x34d399 : 0xef4444;

    this.tileBox.setPosition(wx, wy);
    this.tileBox.setFillStyle(color, 0.2);
    this.tileBox.setStrokeStyle(2, color, 0.92);
    this.tileBox.setVisible(true);

    if (def) {
      if (this.ghostSprite.frame.name !== def.spriteKey) {
        this.ghostSprite.setTexture('atlas_world', def.spriteKey);
      }
      if (def.layer === 'floor') {
        this.ghostSprite.setOrigin(0.5, 0.5);
      } else if (def.category === 'wall' || def.category === 'door') {
        this.ghostSprite.setOrigin(0.5, 0.64);
      } else {
        this.ghostSprite.setOrigin(0.5, 0.72);
      }
      this.ghostSprite.setPosition(wx, wy);
      this.ghostSprite.setTint(color);
      this.ghostSprite.setVisible(true);
    }
  }
}
