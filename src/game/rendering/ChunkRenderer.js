import { GAME_CONFIG } from '../config/gameConfig.js';
import { ObjectPool } from './ObjectPool.js';

const TILE_FRAME_MAP = ['tile_grass_0', 'tile_grass_1', 'tile_dirt', 'tile_camp'];

export class ChunkRenderer {
  constructor(scene) {
    this.scene = scene;
    this.chunkSlots = new Map(); // chunkKey -> { rt, props: [] }
    this.activePropSprites = []; // flat array for fast culling & occlusion

    // Pool 9 RenderTextures (1 draw call per ground chunk!)
    this._rtPool = new ObjectPool(
      () => {
        const rt = this.scene.add.renderTexture(
          0,
          0,
          GAME_CONFIG.CHUNK_PIXEL_SIZE,
          GAME_CONFIG.CHUNK_PIXEL_SIZE
        );
        rt.setOrigin(0, 0);
        rt.setDepth(0);
        if (typeof rt.setRenderMode === 'function') {
          rt.setRenderMode('render');
        }
        return rt;
      },
      (rt) => {
        rt.setVisible(false);
        rt.clear();
        if (typeof rt.render === 'function') {
          rt.render();
        }
      },
      9
    );

    // Pool prop sprites so crossing chunk boundaries causes zero sprite allocations/destroys
    this._propPool = new ObjectPool(
      () => {
        const img = this.scene.add.image(0, 0, 'atlas_world', 'prop_pine_tree');
        return img;
      },
      (img) => {
        img.setVisible(false);
        img.setAlpha(1);
        img.setData('propMeta', null);
      },
      120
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

  _loadChunk(chunk) {
    if (this.chunkSlots.has(chunk.key)) return;

    // 1. Bake 16x16 ground tiles once into pooled RenderTexture
    const rt = this._rtPool.acquire();
    rt.setPosition(chunk.originX, chunk.originY);
    rt.clear();
    const tilesPerRow = GAME_CONFIG.CHUNK_TILES;
    const tileSize = GAME_CONFIG.TILE_SIZE;
    const stampCfg = { originX: 0, originY: 0 };
    for (let ty = 0; ty < tilesPerRow; ty += 1) {
      for (let tx = 0; tx < tilesPerRow; tx += 1) {
        const tileCode = chunk.tiles[ty * tilesPerRow + tx];
        const frame = TILE_FRAME_MAP[tileCode] || 'tile_grass_0';
        rt.stamp('atlas_world', frame, tx * tileSize, ty * tileSize, stampCfg);
      }
    }
    rt.render();
    rt.setVisible(true);

    // 2. Acquire pooled sprites for props with 3/4 top-down footY depth
    const propSprites = [];
    for (let i = 0; i < chunk.props.length; i += 1) {
      const prop = chunk.props[i];
      const sprite = this._propPool.acquire();
      sprite.setTexture('atlas_world', prop.spriteKey);

      if (prop.kind === 'tree_pine') {
        sprite.setOrigin(0.5, 0.9); // foot near trunk base
      } else {
        sprite.setOrigin(0.5, 0.8);
      }

      sprite.setPosition(prop.x, prop.y);
      sprite.setDepth(prop.y); // Y-depth sorting set once per static prop
      sprite.setAlpha(1);
      sprite.setVisible(true);
      sprite.setData('propMeta', prop);
      propSprites.push(sprite);
    }

    this.chunkSlots.set(chunk.key, { rt, propSprites });
  }

  _unloadChunk(chunkKey) {
    const slot = this.chunkSlots.get(chunkKey);
    if (!slot) return;
    this._rtPool.release(slot.rt);
    for (let i = 0; i < slot.propSprites.length; i += 1) {
      this._propPool.release(slot.propSprites[i]);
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
      const rt = slot.rt;
      const inView =
        rt.x + GAME_CONFIG.CHUNK_PIXEL_SIZE >= left &&
        rt.x <= right &&
        rt.y + GAME_CONFIG.CHUNK_PIXEL_SIZE >= top &&
        rt.y <= bottom;
      rt.setVisible(inView);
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

  getPoolStats() {
    return {
      activeChunks: this.chunkSlots.size,
      rtActive: this._rtPool.activeCount,
      rtFree: this._rtPool.freeCount,
      propsActive: this._propPool.activeCount,
      propsFree: this._propPool.freeCount,
    };
  }
}
