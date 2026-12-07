import { getBuildingDef } from '../data/buildings.js';
import { ObjectPool } from './ObjectPool.js';

export class BaseRenderer {
  constructor(scene) {
    this.scene = scene;
    this._activeSprites = new Map(); // structureId -> sprite
    this.tallOccluders = [];

    this._spritePool = new ObjectPool(
      () => this.scene.add.image(0, 0, 'atlas_world', 'bld_floor_wood'),
      (img) => {
        img.setVisible(false);
        img.setAlpha(1);
        img.clearTint();
        img.setData('propMeta', null);
      },
      128
    );
  }

  sync(structuresMap) {
    // 1. Release sprites for removed structures
    for (const [id, sprite] of this._activeSprites.entries()) {
      if (!structuresMap.has(id)) {
        this._spritePool.release(sprite);
        this._activeSprites.delete(id);
      }
    }

    this.tallOccluders.length = 0;

    // 2. Sync active structures
    for (const str of structuresMap.values()) {
      const def = getBuildingDef(str.buildingId);
      if (!def) continue;

      let sprite = this._activeSprites.get(str.structureId);
      if (!sprite) {
        sprite = this._spritePool.acquire();
        sprite.setVisible(true);
        this._activeSprites.set(str.structureId, sprite);
      }

      const targetFrame =
        def.category === 'door' && str.state?.isOpen && def.openSpriteKey
          ? def.openSpriteKey
          : def.spriteKey;

      if (sprite.frame.name !== targetFrame) {
        sprite.setTexture('atlas_world', targetFrame);
      }

      if (str.layer === 'floor') {
        sprite.setOrigin(0.5, 0.5);
        sprite.setPosition(str.x, str.y);
        sprite.setDepth(0.5);
        sprite.setAlpha(1);
        sprite.setData('propMeta', null);
      } else {
        if (def.category === 'wall' || def.category === 'door') {
          sprite.setOrigin(0.5, 0.64);
        } else {
          sprite.setOrigin(0.5, 0.72);
        }
        sprite.setPosition(str.x, str.y);
        sprite.setDepth(str.y);

        const isTall =
          def.isTallOccluder && !(def.category === 'door' && str.state?.isOpen);
        sprite.setData('propMeta', {
          id: str.structureId,
          x: str.x,
          y: str.y,
          isTallOccluder: isTall,
          occluderWidth: def.occluderWidth || 64,
          occluderHeight: def.occluderHeight || 84,
        });

        if (isTall) {
          this.tallOccluders.push(sprite);
        } else {
          sprite.setAlpha(1);
        }
      }
    }
  }

  cullToCamera(camera) {
    if (this._activeSprites.size === 0) return;
    const view = camera.worldView;
    const pad = 128;
    const left = view.x - pad;
    const right = view.right + pad;
    const top = view.y - pad;
    const bottom = view.bottom + pad + 90;

    for (const sprite of this._activeSprites.values()) {
      const visible =
        sprite.x >= left &&
        sprite.x <= right &&
        sprite.y >= top &&
        sprite.y <= bottom;
      sprite.setVisible(visible);
    }
  }
}
