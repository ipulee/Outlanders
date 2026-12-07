import { GAME_CONFIG } from '../config/gameConfig.js';
import { createSeededRng, distanceSq, hash2D } from '../core/MathUtils.js';
import { getResourceNodeDef } from '../data/entities.js';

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

  recordDepletedNode(chunk, propId, respawnAt) {
    let delta = this.state.world.chunkDeltas.get(chunk.key);
    if (!delta) {
      delta = {
        chunkKey: chunk.key,
        zoneId: chunk.zoneId,
        cx: chunk.cx,
        cy: chunk.cy,
        depletedNodes: {},
      };
      this.state.world.chunkDeltas.set(chunk.key, delta);
    }
    delta.depletedNodes[propId] = { respawnAt };
  }

  generateChunkData(cx, cy, nowMs = Date.now()) {
    const key = makeChunkKey(cx, cy);
    const zoneId = this.getZoneId(cx, cy);
    const isBase = zoneId === 'homestead_base';
    const tileCount = GAME_CONFIG.CHUNK_TILES;
    const tileSize = GAME_CONFIG.TILE_SIZE;
    const originX = cx * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    const originY = cy * GAME_CONFIG.CHUNK_PIXEL_SIZE;

    const rng = createSeededRng(hash2D(this.state.world.seed, cx, cy));
    const tiles = new Uint8Array(tileCount * tileCount);

    for (let ty = 0; ty < tileCount; ty += 1) {
      for (let tx = 0; tx < tileCount; tx += 1) {
        const idx = ty * tileCount + tx;
        if (isBase) {
          const inCampPad = tx >= 4 && tx <= 11 && ty >= 4 && ty <= 11;
          const onCrossPath = (tx >= 7 && tx <= 8) || (ty >= 7 && ty <= 8);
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

    const delta = this.state.world.chunkDeltas.get(key);
    if (delta && delta.depletedNodes) {
      for (const [nodeId, info] of Object.entries(delta.depletedNodes)) {
        if (info.respawnAt <= nowMs) {
          delete delta.depletedNodes[nodeId];
        }
      }
    }

    const isDepleted = (id) => Boolean(delta?.depletedNodes?.[id]);
    const props = [];
    const centerCampX = originX + GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
    const centerCampY = originY + GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;

    if (isBase) {
      props.push({
        id: `prop_${key}_campfire`,
        chunkKey: key,
        kind: 'camp_hearth',
        category: 'station',
        stationType: 'furnace',
        spriteKey: 'prop_campfire',
        x: centerCampX + 96,
        y: centerCampY - 56,
        radius: 18,
        solid: true,
        isTallOccluder: false,
        occluderWidth: 0,
        occluderHeight: 0,
      });

      props.push({
        id: `prop_${key}_workbench`,
        chunkKey: key,
        kind: 'camp_workbench',
        category: 'station',
        stationType: 'workbench',
        spriteKey: 'prop_workbench',
        x: centerCampX - 96,
        y: centerCampY - 56,
        radius: 20,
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
        [4, 3, 'twig_pile'],
      ];
      for (let i = 0; i < baseEdgeCoords.length; i += 1) {
        const [tx, ty, kind] = baseEdgeCoords[i];
        const propId = `prop_${key}_${i}`;
        if (isDepleted(propId)) continue;
        props.push(
          this._buildProp(key, propId, kind, originX + tx * tileSize + 32, originY + ty * tileSize + 32)
        );
      }
    } else {
      const isOuterForest =
        cx <= 0 ||
        cy <= 0 ||
        cx >= GAME_CONFIG.WORLD_CHUNKS_X - 1 ||
        cy >= GAME_CONFIG.WORLD_CHUNKS_Y - 1;

      const targetPropCount = 28 + Math.floor(rng() * 10);
      let attempts = 0;
      let created = 0;

      while (created < targetPropCount && attempts < targetPropCount * 4) {
        attempts += 1;
        const tx = Math.floor(rng() * tileCount);
        const ty = Math.floor(rng() * tileCount);
        const tileCode = tiles[ty * tileCount + tx];
        if (tileCode === 2) continue;

        const px = originX + tx * tileSize + 18 + rng() * 28;
        const py = originY + ty * tileSize + 18 + rng() * 28;

        let overlaps = false;
        for (let j = 0; j < props.length; j += 1) {
          if (distanceSq(px, py, props[j].x, props[j].y) < 56 * 56) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        const roll = rng();
        let kind = 'tree_pine';
        if (isOuterForest && roll > 0.90) kind = 'tree_hardwood';
        else if (roll > 0.80) kind = 'rock_copper';
        else if (roll > 0.65) kind = 'rock_boulder';
        else if (roll > 0.50) kind = 'bush_berry';
        else if (roll > 0.39) kind = 'herb_patch';
        else if (roll > 0.30) kind = 'twig_pile';

        const propId = `prop_${key}_${created}`;
        created += 1;
        if (isDepleted(propId)) continue;

        props.push(this._buildProp(key, propId, kind, px, py));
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

  _buildProp(chunkKey, id, kind, x, y) {
    const def = getResourceNodeDef(kind);
    if (!def) {
      return {
        id,
        chunkKey,
        kind,
        actionType: null,
        spriteKey: 'prop_stone_rock',
        x,
        y,
        radius: 18,
        solid: true,
        isTallOccluder: false,
        occluderWidth: 0,
        occluderHeight: 0,
      };
    }

    return {
      id,
      chunkKey,
      kind,
      actionType: def.actionType,
      spriteKey: def.spriteKey,
      x,
      y,
      hp: def.maxHp,
      maxHp: def.maxHp,
      radius: def.colliderRadius,
      solid: def.solid,
      isTallOccluder: def.isTallOccluder,
      occluderWidth: def.occluderWidth,
      occluderHeight: def.occluderHeight,
    };
  }

  processRespawns(nowMs = Date.now()) {
    const respawned = [];
    for (const [chunkKey, delta] of this.state.world.chunkDeltas.entries()) {
      if (!delta || !delta.depletedNodes) continue;
      const expiredIds = [];
      for (const [nodeId, info] of Object.entries(delta.depletedNodes)) {
        if (info.respawnAt <= nowMs) {
          expiredIds.push(nodeId);
        }
      }
      if (expiredIds.length === 0) continue;

      for (let i = 0; i < expiredIds.length; i += 1) {
        delete delta.depletedNodes[expiredIds[i]];
      }
      this.state.dirtyStores.worldChunks.add(chunkKey);

      const activeChunk = this.state.world.activeChunks.get(chunkKey);
      if (activeChunk) {
        const freshChunk = this.generateChunkData(activeChunk.cx, activeChunk.cy, nowMs);
        for (let i = 0; i < expiredIds.length; i += 1) {
          const targetId = expiredIds[i];
          if (activeChunk.props.some((p) => p.id === targetId)) continue;
          const freshProp = freshChunk.props.find((p) => p.id === targetId);
          if (freshProp) {
            activeChunk.props.push(freshProp);
            this.spatialGrid.insert(freshProp);
            respawned.push({ chunkKey, prop: freshProp });
          }
        }
      }
    }

    if (respawned.length > 0) {
      this.eventBus.emit('NODES_RESPAWNED', respawned);
    }
    return respawned;
  }

  syncActiveWindow(force = false, nowMs = Date.now()) {
    this.processRespawns(nowMs);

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
          const chunk = this.generateChunkData(ncx, ncy, nowMs);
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
