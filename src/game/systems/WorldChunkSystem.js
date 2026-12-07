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
    const chebyshevDist = Math.max(
      Math.abs(cx - GAME_CONFIG.BASE_CHUNK_X),
      Math.abs(cy - GAME_CONFIG.BASE_CHUNK_Y)
    );
    if (chebyshevDist <= 1) {
      return 'outland_woods';
    }
    if (
      cy === 0 ||
      (cx === GAME_CONFIG.WORLD_CHUNKS_X - 1 && cy < GAME_CONFIG.WORLD_CHUNKS_Y - 1)
    ) {
      return 'iron_hills';
    }
    return 'deep_forest';
  }

  _normalizeNodeEntry(raw) {
    if (typeof raw === 'number') {
      return { respawnAt: raw, charges: null };
    }
    if (raw && typeof raw === 'object') {
      return {
        respawnAt: typeof raw.respawnAt === 'number' ? raw.respawnAt : 0,
        charges: raw.charges && typeof raw.charges === 'object' ? raw.charges : null,
      };
    }
    return { respawnAt: 0, charges: null };
  }

  _computeFoliageDepleted(def, actionCharges) {
    if (!def || def.nodeType !== 'logging' || !actionCharges) return false;
    return typeof actionCharges.gather_leaf === 'number' && actionCharges.gather_leaf <= 0;
  }

  _ensureChunkDelta(chunk) {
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
    } else if (!delta.depletedNodes) {
      delta.depletedNodes = {};
    }
    return delta;
  }

  recordDepletedNode(chunk, propId, respawnAt) {
    const delta = this._ensureChunkDelta(chunk);
    delta.depletedNodes[propId] = { respawnAt };
  }

  recordSecondaryActionState(chunk, propId, actionId, remaining, respawnAt = 0) {
    const delta = this._ensureChunkDelta(chunk);
    const existing = this._normalizeNodeEntry(delta.depletedNodes[propId]);
    const charges = existing.charges ? { ...existing.charges } : {};
    charges[actionId] = { remaining, respawnAt };
    const entry = { charges };
    if (existing.respawnAt > 0) {
      entry.respawnAt = existing.respawnAt;
    }
    delta.depletedNodes[propId] = entry;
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
      for (const [nodeId, rawInfo] of Object.entries(delta.depletedNodes)) {
        const info = this._normalizeNodeEntry(rawInfo);
        if (info.respawnAt > 0) {
          if (info.respawnAt <= nowMs) {
            delete delta.depletedNodes[nodeId];
          } else if (typeof rawInfo === 'number') {
            delta.depletedNodes[nodeId] = { respawnAt: info.respawnAt };
          }
          continue;
        }
        if (info.charges) {
          for (const [actId, ch] of Object.entries(info.charges)) {
            const chRespawn = ch && typeof ch === 'object' ? Number(ch.respawnAt) || 0 : 0;
            const chRemaining = ch && typeof ch === 'object' ? Number(ch.remaining) || 0 : Number(ch);
            if (chRemaining <= 0 && chRespawn > 0 && chRespawn <= nowMs) {
              delete info.charges[actId];
            }
          }
          if (Object.keys(info.charges).length === 0) {
            delete delta.depletedNodes[nodeId];
          }
        } else {
          delete delta.depletedNodes[nodeId];
        }
      }
    }

    const isDepleted = (id) => {
      const raw = delta?.depletedNodes?.[id];
      if (!raw) return false;
      const info = this._normalizeNodeEntry(raw);
      return info.respawnAt > nowMs;
    };
    const getNodeDelta = (id) => delta?.depletedNodes?.[id] || null;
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
          this._buildProp(
            key,
            propId,
            kind,
            originX + tx * tileSize + 32,
            originY + ty * tileSize + 32,
            getNodeDelta(propId)
          )
        );
      }
    } else {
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
        if (zoneId === 'deep_forest') {
          if (roll > 0.72) kind = 'node_hardwood_tree';
          else if (roll > 0.56) kind = 'herb_patch';
          else if (roll > 0.44) kind = 'bush_berry';
          else if (roll > 0.34) kind = 'twig_pile';
          else if (roll > 0.28) kind = 'rock_boulder';
        } else if (zoneId === 'iron_hills') {
          if (roll > 0.72) kind = 'node_iron_vein';
          else if (roll > 0.54) kind = 'node_coal_deposit';
          else if (roll > 0.38) kind = 'rock_copper';
          else if (roll > 0.22) kind = 'rock_boulder';
          else if (roll > 0.14) kind = 'herb_patch';
          else kind = 'tree_pine';
        } else {
          if (roll > 0.80) kind = 'rock_copper';
          else if (roll > 0.66) kind = 'rock_boulder';
          else if (roll > 0.50) kind = 'bush_berry';
          else if (roll > 0.39) kind = 'herb_patch';
          else if (roll > 0.30) kind = 'twig_pile';
        }

        const propId = `prop_${key}_${created}`;
        created += 1;
        if (isDepleted(propId)) continue;

        props.push(this._buildProp(key, propId, kind, px, py, getNodeDelta(propId)));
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

  _buildProp(chunkKey, id, kind, x, y, nodeDelta = null) {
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

    let actionCharges = null;
    if (Array.isArray(def.gatherActions) && def.gatherActions.length > 0) {
      actionCharges = {};
      const normalizedDelta = this._normalizeNodeEntry(nodeDelta);
      const savedCharges = normalizedDelta.charges;
      for (let i = 0; i < def.gatherActions.length; i += 1) {
        const act = def.gatherActions[i];
        if (act.isPrimary) continue;
        const maxCh = act.maxCharges || 1;
        const saved = savedCharges ? savedCharges[act.id] : null;
        if (typeof saved === 'number') {
          actionCharges[act.id] = Math.max(0, Math.min(maxCh, saved));
        } else if (saved && typeof saved === 'object' && typeof saved.remaining === 'number') {
          actionCharges[act.id] = Math.max(0, Math.min(maxCh, saved.remaining));
        } else {
          actionCharges[act.id] = maxCh;
        }
      }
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
      actionCharges,
      foliageDepleted: this._computeFoliageDepleted(def, actionCharges),
    };
  }

  processRespawns(nowMs = Date.now()) {
    const respawned = [];
    for (const [chunkKey, delta] of this.state.world.chunkDeltas.entries()) {
      if (!delta || !delta.depletedNodes) continue;
      const expiredIds = [];
      let secondaryDirty = false;

      for (const [nodeId, rawInfo] of Object.entries(delta.depletedNodes)) {
        const info = this._normalizeNodeEntry(rawInfo);
        if (info.respawnAt > 0) {
          if (info.respawnAt <= nowMs) {
            expiredIds.push(nodeId);
          }
          continue;
        }

        if (info.charges) {
          const restoredActions = [];
          for (const [actId, ch] of Object.entries(info.charges)) {
            const chRespawn = ch && typeof ch === 'object' ? Number(ch.respawnAt) || 0 : 0;
            const chRemaining = ch && typeof ch === 'object' ? Number(ch.remaining) || 0 : Number(ch);
            if (chRemaining <= 0 && chRespawn > 0 && chRespawn <= nowMs) {
              delete info.charges[actId];
              restoredActions.push(actId);
            }
          }
          if (restoredActions.length > 0) {
            secondaryDirty = true;
            if (Object.keys(info.charges).length === 0) {
              delete delta.depletedNodes[nodeId];
            }
            const activeChunk = this.state.world.activeChunks.get(chunkKey);
            if (activeChunk) {
              const prop = activeChunk.props.find((p) => p.id === nodeId);
              if (prop) {
                const def = getResourceNodeDef(prop.kind);
                if (def && Array.isArray(def.gatherActions)) {
                  if (!prop.actionCharges) prop.actionCharges = {};
                  for (let j = 0; j < restoredActions.length; j += 1) {
                    const actId = restoredActions[j];
                    const actDef = def.gatherActions.find((a) => a.id === actId);
                    if (actDef) {
                      prop.actionCharges[actId] = actDef.maxCharges || 1;
                    }
                  }
                  prop.foliageDepleted = this._computeFoliageDepleted(def, prop.actionCharges);
                  this.eventBus.emit('NODE_VISUAL_UPDATED', {
                    propId: prop.id,
                    chunkKey,
                    foliageDepleted: prop.foliageDepleted,
                  });
                }
              }
            }
          }
        }
      }

      if (secondaryDirty) {
        this.state.dirtyStores.worldChunks.add(chunkKey);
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
