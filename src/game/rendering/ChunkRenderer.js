import { GAME_CONFIG } from '../config/gameConfig.js';
import { ObjectPool } from './ObjectPool.js';

const TILE_FRAME_MAP = ['tile_grass_0', 'tile_grass_1', 'tile_dirt', 'tile_camp'];

export class ChunkRenderer {
  constructor(scene) {
    this.scene = scene;
    this.chunkSlots = new Map();
    this.activePropSprites = [];
    this._propSpriteMap = new Map(); // propId -> sprite
    this._shakingProps = []; // { sprite, baseX, remainingMs }
    this._groundSlotSeq = 0;

    const atlasTex = this.scene.textures.get('atlas_world');
    this._atlasSource = atlasTex.getSourceImage();
    this._tileFrameCoords = TILE_FRAME_MAP.map((frameName) => {
      const f = atlasTex.get(frameName);
      return {
        cutX: f.cutX,
        cutY: f.cutY,
        cutWidth: f.cutWidth,
        cutHeight: f.cutHeight,
      };
    });

    this._groundPool = new ObjectPool(
      () => {
        const texKey = `chunk_ground_slot_${this._groundSlotSeq}`;
        this._groundSlotSeq += 1;
        const canvasTex = this.scene.textures.exists(texKey)
          ? this.scene.textures.get(texKey)
          : this.scene.textures.createCanvas(
              texKey,
              GAME_CONFIG.CHUNK_PIXEL_SIZE,
              GAME_CONFIG.CHUNK_PIXEL_SIZE
            );
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = false;
        const img = this.scene.add.image(0, 0, texKey);
        img.setOrigin(0, 0);
        img.setDepth(0);
        img.setVisible(false);
        return { texKey, canvasTex, ctx, img };
      },
      (slot) => {
        slot.img.setVisible(false);
      },
      9
    );

    this._propPool = new ObjectPool(
      () => this.scene.add.image(0, 0, 'atlas_world', 'prop_pine_tree'),
      (img) => {
        img.setVisible(false);
        img.setAlpha(1);
        img.clearTint();
        img.setScale(1, 1);
        img.setData('propMeta', null);
      },
      140
    );
  }

  applyChunkDiff({ loaded, unloaded }) {
    for (let i = 0; i < unloaded.length; i += 1) {
      this._unloadChunk(unloaded[i].key);
    }
    for (let i = 0; i < loaded.length; i += 1) {
      this._loadChunk(loaded[i]);
    }
    this._rebuildActivePropList();
  }

  loadInitialChunks(activeChunksMap) {
    for (const chunk of activeChunksMap.values()) {
      this._loadChunk(chunk);
    }
    this._rebuildActivePropList();
  }

  shakeProp(propId) {
    const sprite = this._propSpriteMap.get(propId);
    if (!sprite) return;
    const meta = sprite.getData('propMeta');
    const baseX = meta ? meta.x : sprite.x;
    let existing = null;
    for (let i = 0; i < this._shakingProps.length; i += 1) {
      if (this._shakingProps[i].sprite === sprite) {
        existing = this._shakingProps[i];
        break;
      }
    }
    if (existing) {
      existing.remainingMs = 150;
      existing.baseX = baseX;
    } else {
      this._shakingProps.push({ sprite, baseX, remainingMs: 150 });
    }
  }

  removeDepletedProp(chunkKey, propId) {
    const sprite = this._propSpriteMap.get(propId);
    if (sprite) {
      this._propSpriteMap.delete(propId);
      this._propPool.release(sprite);
      const slot = this.chunkSlots.get(chunkKey);
      if (slot) {
        const idx = slot.propSprites.indexOf(sprite);
        if (idx !== -1) slot.propSprites.splice(idx, 1);
      }
      this._rebuildActivePropList();
    }
  }

  addRespawnedProps(respawnedList) {
    for (let i = 0; i < respawnedList.length; i += 1) {
      const { chunkKey, prop } = respawnedList[i];
      const slot = this.chunkSlots.get(chunkKey);
      if (!slot || this._propSpriteMap.has(prop.id)) continue;

      const sprite = this._propPool.acquire();
      sprite.setTexture('atlas_world', prop.spriteKey);
      if (
        prop.kind === 'tree_pine' ||
        prop.kind === 'tree_hardwood' ||
        prop.kind === 'node_hardwood_tree'
      ) {
        sprite.setOrigin(0.5, 0.9);
      } else {
        sprite.setOrigin(0.5, 0.8);
      }
      sprite.setPosition(prop.x, prop.y);
      sprite.setDepth(prop.y);
      sprite.setAlpha(1);
      this._applyPropVisualState(sprite, prop);
      sprite.setVisible(true);
      sprite.setData('propMeta', prop);
      slot.propSprites.push(sprite);
      this._propSpriteMap.set(prop.id, sprite);
    }
    this._rebuildActivePropList();
  }

  refreshPropVisual(propId, patch = null) {
    const sprite = this._propSpriteMap.get(propId);
    if (!sprite) return;
    const meta = sprite.getData('propMeta');
    if (meta && patch && typeof patch.foliageDepleted === 'boolean') {
      meta.foliageDepleted = patch.foliageDepleted;
    }
    this._applyPropVisualState(sprite, meta || patch);
  }

  _applyPropVisualState(sprite, prop) {
    if (!sprite || !prop) return;
    if (prop.foliageDepleted) {
      sprite.setTint(0xbfa78a);
      sprite.setScale(0.95, 0.96);
    } else {
      sprite.clearTint();
      sprite.setScale(1, 1);
    }
  }

  updateEffects(deltaMs) {
    for (let i = this._shakingProps.length - 1; i >= 0; i -= 1) {
      const item = this._shakingProps[i];
      item.remainingMs -= deltaMs;
      if (item.remainingMs <= 0) {
        item.sprite.x = item.baseX;
        this._shakingProps.splice(i, 1);
      } else {
        item.sprite.x = item.baseX + Math.sin(item.remainingMs * 0.14) * 3.5;
      }
    }
  }

  _loadChunk(chunk) {
    if (this.chunkSlots.has(chunk.key)) return;

    const groundSlot = this._groundPool.acquire();
    const ctx = groundSlot.ctx;
    const tilesPerRow = GAME_CONFIG.CHUNK_TILES;
    const tileSize = GAME_CONFIG.TILE_SIZE;

    for (let ty = 0; ty < tilesPerRow; ty += 1) {
      for (let tx = 0; tx < tilesPerRow; tx += 1) {
        const tileCode = chunk.tiles[ty * tilesPerRow + tx];
        const frame = this._tileFrameCoords[tileCode] || this._tileFrameCoords[0];
        ctx.drawImage(
          this._atlasSource,
          frame.cutX,
          frame.cutY,
          frame.cutWidth,
          frame.cutHeight,
          tx * tileSize,
          ty * tileSize,
          tileSize,
          tileSize
        );
      }
    }
    if (chunk.zoneId === 'deep_forest') {
      ctx.fillStyle = 'rgba(10, 38, 22, 0.25)';
      ctx.fillRect(0, 0, GAME_CONFIG.CHUNK_PIXEL_SIZE, GAME_CONFIG.CHUNK_PIXEL_SIZE);
    } else if (chunk.zoneId === 'iron_hills') {
      ctx.fillStyle = 'rgba(116, 102, 78, 0.28)';
      ctx.fillRect(0, 0, GAME_CONFIG.CHUNK_PIXEL_SIZE, GAME_CONFIG.CHUNK_PIXEL_SIZE);
    }

    groundSlot.canvasTex.refresh();
    groundSlot.img.setPosition(chunk.originX, chunk.originY);
    groundSlot.img.setVisible(true);

    const propSprites = [];
    for (let i = 0; i < chunk.props.length; i += 1) {
      const prop = chunk.props[i];
      const sprite = this._propPool.acquire();
      sprite.setTexture('atlas_world', prop.spriteKey);

      if (
        prop.kind === 'tree_pine' ||
        prop.kind === 'tree_hardwood' ||
        prop.kind === 'node_hardwood_tree'
      ) {
        sprite.setOrigin(0.5, 0.9);
      } else {
        sprite.setOrigin(0.5, 0.8);
      }

      sprite.setPosition(prop.x, prop.y);
      sprite.setDepth(prop.y);
      sprite.setAlpha(1);
      this._applyPropVisualState(sprite, prop);
      sprite.setVisible(true);
      sprite.setData('propMeta', prop);
      propSprites.push(sprite);
      this._propSpriteMap.set(prop.id, sprite);
    }

    this.chunkSlots.set(chunk.key, { groundSlot, propSprites });
  }

  _unloadChunk(chunkKey) {
    const slot = this.chunkSlots.get(chunkKey);
    if (!slot) return;
    this._groundPool.release(slot.groundSlot);
    for (let i = 0; i < slot.propSprites.length; i += 1) {
      const spr = slot.propSprites[i];
      const meta = spr.getData('propMeta');
      if (meta) this._propSpriteMap.delete(meta.id);
      this._propPool.release(spr);
    }
    this.chunkSlots.delete(chunkKey);
  }

  _rebuildActivePropList() {
    this.activePropSprites.length = 0;
    for (const slot of this.chunkSlots.values()) {
      for (let i = 0; i < slot.propSprites.length; i += 1) {
        this.activePropSprites.push(slot.propSprites[i]);
      }
    }
  }

  cullToCamera(camera) {
    const view = camera.worldView;
    const pad = 128;
    const left = view.x - pad;
    const right = view.right + pad;
    const top = view.y - pad;
    const bottom = view.bottom + pad + 90;

    for (const slot of this.chunkSlots.values()) {
      const img = slot.groundSlot.img;
      const inView =
        img.x + GAME_CONFIG.CHUNK_PIXEL_SIZE >= left &&
        img.x <= right &&
        img.y + GAME_CONFIG.CHUNK_PIXEL_SIZE >= top &&
        img.y <= bottom;
      img.setVisible(inView);
    }

    for (let i = 0; i < this.activePropSprites.length; i += 1) {
      const sprite = this.activePropSprites[i];
      const visible =
        sprite.x >= left &&
        sprite.x <= right &&
        sprite.y >= top &&
        sprite.y <= bottom;
      sprite.setVisible(visible);
    }
  }
}
