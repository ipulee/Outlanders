import { GAME_CONFIG } from '../config/gameConfig.js';
import { createSeededRng, distanceSq, hash2D } from '../core/MathUtils.js';

export function makeChunkKey(cx, cy) {
  return `${cx}_${cy}`;
}

export function worldToChunkCoords(worldX, worldY) {
  const cx = Math.floor(worldX / GAME_CONFIG.CHUNK_PIXEL_SIZE);
  const cy = Math.floor(worldY / GAME_CONFIG.CHUNK_PIXEL_SIZE);
  return { cx, cy };
}

export class WorldChunkSystem {
  constructor(gameState, spatialGrid, eventBus) {
    this.state = gameState;
    this.spatialGrid = spatialGrid;
    this.eventBus = eventBus;
  }

  isChunkInBounds(cx, cy) {
    return (
      cx >= 0 &&
      cy >= 0 &&
      cx < GAME_CONFIG.WORLD_CHUNKS_X &&
      cy < GAME_CONFIG.WORLD_CHUNKS_Y
    );
  }

  getZoneId(cx, cy) {
    if (cx === GAME_CONFIG.BASE_CHUNK_X && cy === GAME_CONFIG.BASE_CHUNK_Y) {
      return 'homestead_base';
    }
    return 'outland_woods';
  }

  generateChunkData(cx, cy) {
    const key = makeChunkKey(cx, cy);
    const zoneId = this.getZoneId(cx, cy);
    const isBase = zoneId === 'homestead_base';
    const tileCount = GAME_CONFIG.CHUNK_TILES;
    const tileSize = GAME_CONFIG.TILE_SIZE;
    const originX = cx * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    const originY = cy * GAME_CONFIG.CHUNK_PIXEL_SIZE;

    const rng = createSeededRng(hash2D(this.state.world.seed, cx, cy));
    const tiles = new Uint8Array(tileCount * tileCount);

    // Tile codes: 0 = forest_grass, 1 = forest_grass_alt, 2 = dirt_path, 3 = camp_ground
    for (let ty = 0; ty < tileCount; ty += 1) {
      for (let tx = 0; tx < tileCount; tx += 1) {
        const idx = ty * tileCount + tx;
        if (isBase) {
          const inCampPad = tx >= 4 && tx <= 11 && ty >= 4 && ty <= 11;
          const onCrossPath =
            (tx >= 7 && tx <= 8) || (ty >= 7 && ty <= 8);
          tiles[idx] = inCampPad ? 3 : onCrossPath ? 2 : rng() < 0.35 ? 1 : 0;
        } else {
          const onRoad =
            (cx === GAME_CONFIG.BASE_CHUNK_X && (tx === 7 || tx === 8)) ||
            (cy === GAME_CONFIG.BASE_CHUNK_Y && (ty === 7 || ty === 8));
          if (onRoad && rng() < 0.85) {
            tiles[idx] = 2;
          } else {
            tiles[idx] = rng() < 0.38 ? 1 : 0;
          }
        }
      }
    }

    const props = [];
    const centerCampX = originX + GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
    const centerCampY = originY + GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;

    if (isBase) {
      // Campfire & perimeter marker rocks cleanly outside center spawn pad
      props.push({
        id: `prop_${key}_campfire`,
        chunkKey: key,
        kind: 'camp_hearth',
        spriteKey: 'prop_campfire',
        x: centerCampX + 96,
        y: centerCampY - 56,
        radius: 18,
        solid: true,
        isTallOccluder: false,
        occluderWidth: 0,
        occluderHeight: 0,
      });

      const baseEdgeCoords = [
        [2, 2, 'tree_pine'],
        [13, 2, 'tree_pine'],
        [2, 13, 'tree_pine'],
        [13, 13, 'tree_pine'],
        [3, 12, 'rock_boulder'],
        [12, 3, 'bush_berry'],
      ];
      for (let i = 0; i < baseEdgeCoords.length; i += 1) {
        const [tx, ty, kind] = baseEdgeCoords[i];
        props.push(this._buildProp(key, i, kind, originX + tx * tileSize + 32, originY + ty * tileSize + 32));
      }
    } else {
      // Forest Outskirts deterministic resource layout (trees, rocks, berry bushes)
      const targetPropCount = 26 + Math.floor(rng() * 10);
      let attempts = 0;
      let created = 0;

      while (created < targetPropCount && attempts < targetPropCount * 4) {
        attempts += 1;
        const tx = Math.floor(rng() * tileCount);
        const ty = Math.floor(rng() * tileCount);
        const tileCode = tiles[ty * tileCount + tx];
        if (tileCode === 2) continue; // keep dirt path walkable

        const px = originX + tx * tileSize + 18 + rng() * 28;
        const py = originY + ty * tileSize + 18 + rng() * 28;

        let overlaps = false;
        for (let j = 0; j < props.length; j += 1) {
          if (distanceSq(px, py, props[j].x, props[j].y) < 58 * 58) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        const roll = rng();
        let kind = 'tree_pine';
        if (roll > 0.84) kind = 'rock_copper';
        else if (roll > 0.68) kind = 'rock_boulder';
        else if (roll > 0.52) kind = 'bush_berry';

        props.push(this._buildProp(key, created, kind, px, py));
        created += 1;
      }
    }

    return {
      key,
      cx,
      cy,
      zoneId,
      originX,
      originY,
      tiles,
      props,
    };
  }

  _buildProp(chunkKey, index, kind, x, y) {
    if (kind === 'tree_pine') {
      return {
        id: `prop_${chunkKey}_${index}`,
        chunkKey,
        kind,
        actionType: 'chop',
        spriteKey: 'prop_pine_tree',
        x,
        y,
        radius: 17,
        solid: true,
        isTallOccluder: true,
        occluderWidth: 74,
        occluderHeight: 112,
      };
    }
    if (kind === 'rock_copper') {
      return {
        id: `prop_${chunkKey}_${index}`,
        chunkKey,
        kind,
        actionType: 'mine',
        spriteKey: 'prop_copper_rock',
        x,
        y,
        radius: 20,
        solid: true,
        isTallOccluder: false,
        occluderWidth: 0,
        occluderHeight: 0,
      };
    }
    if (kind === 'rock_boulder') {
      return {
        id: `prop_${chunkKey}_${index}`,
        chunkKey,
        kind,
        actionType: 'mine',
        spriteKey: 'prop_stone_rock',
        x,
        y,
        radius: 19,
        solid: true,
        isTallOccluder: false,
        occluderWidth: 0,
        occluderHeight: 0,
      };
    }
    return {
      id: `prop_${chunkKey}_${index}`,
      chunkKey,
      kind: 'bush_berry',
      actionType: 'gather',
      spriteKey: 'prop_berry_bush',
      x,
      y,
      radius: 14,
      solid: false,
      isTallOccluder: false,
      occluderWidth: 0,
      occluderHeight: 0,
    };
  }

  syncActiveWindow(force = false) {
    const { x, y } = this.state.player;
    const { cx, cy } = worldToChunkCoords(x, y);
    const prevCx = this.state.player.currentChunkX;
    const prevCy = this.state.player.currentChunkY;

    if (!force && cx === prevCx && cy === prevCy && this.state.world.activeChunks.size > 0) {
      return { loaded: [], unloaded: [] };
    }

    this.state.player.currentChunkX = cx;
    this.state.player.currentChunkY = cy;
    const nextZoneId = this.getZoneId(cx, cy);
    if (nextZoneId !== this.state.player.zoneId) {
      this.state.player.zoneId = nextZoneId;
      this.state.uiFlags.hudDirty = true;
      this.eventBus.emit('ZONE_CHANGED', { zoneId: nextZoneId, cx, cy });
    }
    this.state.uiFlags.minimapDirty = true;

    const desiredKeys = new Set();
    const radius = GAME_CONFIG.ACTIVE_CHUNK_RADIUS;
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const ncx = cx + dx;
        const ncy = cy + dy;
        if (this.isChunkInBounds(ncx, ncy)) {
          desiredKeys.add(makeChunkKey(ncx, ncy));
        }
      }
    }

    const unloaded = [];
    for (const [key, chunk] of this.state.world.activeChunks.entries()) {
      if (!desiredKeys.has(key)) {
        for (let i = 0; i < chunk.props.length; i += 1) {
          this.spatialGrid.remove(chunk.props[i].id);
        }
        this.state.world.activeChunks.delete(key);
        unloaded.push(chunk);
      }
    }

    const loaded = [];
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const ncx = cx + dx;
        const ncy = cy + dy;
        if (!this.isChunkInBounds(ncx, ncy)) continue;
        const key = makeChunkKey(ncx, ncy);
        if (!this.state.world.activeChunks.has(key)) {
          const chunk = this.generateChunkData(ncx, ncy);
          this.state.world.activeChunks.set(key, chunk);
          for (let i = 0; i < chunk.props.length; i += 1) {
            this.spatialGrid.insert(chunk.props[i]);
          }
          loaded.push(chunk);
        }
      }
    }

    if (loaded.length > 0 || unloaded.length > 0) {
      this.eventBus.emit('CHUNKS_UPDATED', { cx, cy, loaded, unloaded });
    }
    return { loaded, unloaded };
  }
}
