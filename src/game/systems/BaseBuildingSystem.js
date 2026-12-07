import { GAME_CONFIG } from '../config/gameConfig.js';
import { createMaterialInstance, generateInstanceId } from '../core/AttributeUtils.js';
import { distanceSq } from '../core/MathUtils.js';
import { getBuildingDef } from '../data/buildings.js';
import { makeChunkKey } from './WorldChunkSystem.js';

const FACING_OFFSETS = Object.freeze({
  n: { x: 0, y: -1 },
  ne: { x: 0.7071, y: -0.7071 },
  e: { x: 1, y: 0 },
  se: { x: 0.7071, y: 0.7071 },
  s: { x: 0, y: 1 },
  sw: { x: -0.7071, y: 0.7071 },
  w: { x: -1, y: 0 },
  nw: { x: -0.7071, y: -0.7071 },
});

export class BaseBuildingSystem {
  constructor({ gameState, spatialGrid, inventorySystem, eventBus }) {
    this.state = gameState;
    this.spatialGrid = spatialGrid;
    this.inventory = inventorySystem;
    this.eventBus = eventBus;

    this._baseChunkKey = makeChunkKey(GAME_CONFIG.BASE_CHUNK_X, GAME_CONFIG.BASE_CHUNK_Y);
    this._minBuildTileX = GAME_CONFIG.BASE_CHUNK_X * GAME_CONFIG.CHUNK_TILES + 1;
    this._maxBuildTileX = (GAME_CONFIG.BASE_CHUNK_X + 1) * GAME_CONFIG.CHUNK_TILES - 2;
    this._minBuildTileY = GAME_CONFIG.BASE_CHUNK_Y * GAME_CONFIG.CHUNK_TILES + 1;
    this._maxBuildTileY = (GAME_CONFIG.BASE_CHUNK_Y + 1) * GAME_CONFIG.CHUNK_TILES - 2;

    this._unsubs = [];
    if (this.eventBus) {
      this._unsubs.push(
        this.eventBus.on('CHUNKS_UPDATED', ({ loaded, unloaded }) => {
          const baseLoaded = loaded?.some((c) => c.key === this._baseChunkKey);
          const baseUnloaded = unloaded?.some((c) => c.key === this._baseChunkKey);
          if (baseUnloaded) {
            for (const str of this.state.base.structures.values()) {
              this.spatialGrid.remove(str.structureId);
            }
          }
          if (baseLoaded) {
            this.syncStructuresToSpatialGrid();
          }
        })
      );
    }
  }

  worldToTile(worldX, worldY) {
    return {
      tileX: Math.floor(worldX / GAME_CONFIG.TILE_SIZE),
      tileY: Math.floor(worldY / GAME_CONFIG.TILE_SIZE),
    };
  }

  tileToWorldCenter(tileX, tileY) {
    return {
      x: tileX * GAME_CONFIG.TILE_SIZE + GAME_CONFIG.TILE_SIZE * 0.5,
      y: tileY * GAME_CONFIG.TILE_SIZE + GAME_CONFIG.TILE_SIZE * 0.5,
    };
  }

  isTileInBaseBuildZone(tileX, tileY) {
    return (
      tileX >= this._minBuildTileX &&
      tileX <= this._maxBuildTileX &&
      tileY >= this._minBuildTileY &&
      tileY <= this._maxBuildTileY
    );
  }

  getStructureAt(tileX, tileY, layer = 'object') {
    for (const str of this.state.base.structures.values()) {
      if (str.tileX === tileX && str.tileY === tileY && str.layer === layer) {
        return str;
      }
    }
    return null;
  }

  getCostAvailability(buildingId) {
    const def = getBuildingDef(buildingId);
    if (!def) return [];
    const bagItems = this.inventory.getBagItems();
    return def.cost.map((req) => {
      let have = 0;
      for (let i = 0; i < bagItems.length; i += 1) {
        const it = bagItems[i];
        if (req.acceptedCategories.includes(it.category)) {
          have += it.quantity;
        }
      }
      return {
        labelId: req.labelId,
        required: req.qty,
        have,
        satisfied: have >= req.qty,
      };
    });
  }

  hasMaterialsForBuilding(buildingId) {
    const checks = this.getCostAvailability(buildingId);
    return checks.length > 0 && checks.every((c) => c.satisfied);
  }

  canPlaceStructure(buildingId, tileX, tileY) {
    const def = getBuildingDef(buildingId);
    const { x: worldX, y: worldY } = this.tileToWorldCenter(tileX, tileY);
    if (!def) {
      return { valid: false, reason: 'UNKNOWN_BUILDING', tileX, tileY, worldX, worldY };
    }

    if (this.state.player.zoneId !== 'homestead_base' || !this.isTileInBaseBuildZone(tileX, tileY)) {
      return { valid: false, reason: 'OUTSIDE_BASE', tileX, tileY, worldX, worldY };
    }

    const existingSameLayer = this.getStructureAt(tileX, tileY, def.layer);
    if (existingSameLayer) {
      return { valid: false, reason: 'OCCUPIED', tileX, tileY, worldX, worldY };
    }

    if (def.requiresFloor) {
      const floor = this.getStructureAt(tileX, tileY, 'floor');
      if (!floor) {
        return { valid: false, reason: 'NEED_FLOOR', tileX, tileY, worldX, worldY };
      }
    }

    // Cek rintangan alam / api unggun bawaan di Kamp Awal
    const baseChunk = this.state.world.activeChunks.get(this._baseChunkKey);
    if (baseChunk && baseChunk.props) {
      for (let i = 0; i < baseChunk.props.length; i += 1) {
        const pr = baseChunk.props[i];
        if (distanceSq(worldX, worldY, pr.x, pr.y) < 42 * 42) {
          return { valid: false, reason: 'OCCUPIED', tileX, tileY, worldX, worldY };
        }
      }
    }

    // Jangan bangun tembok/peti tepat di atas posisi berdiri pemain
    if (def.blocksMovement) {
      const p = this.state.player;
      if (Math.abs(p.x - worldX) < 38 && Math.abs(p.y - worldY) < 38) {
        return { valid: false, reason: 'PLAYER_BLOCKING', tileX, tileY, worldX, worldY };
      }
    }

    if (!this.hasMaterialsForBuilding(buildingId)) {
      return { valid: false, reason: 'NO_MATERIAL', tileX, tileY, worldX, worldY };
    }

    return { valid: true, reason: null, tileX, tileY, worldX, worldY };
  }

  setBuildMode(active, selectedBuildingId = null) {
    const bm = this.state.base.buildMode;
    bm.active = Boolean(active);
    if (selectedBuildingId && getBuildingDef(selectedBuildingId)) {
      bm.selectedBuildingId = selectedBuildingId;
    }
    this.updateBuildCursor();
    this.state.uiFlags.buildDirty = true;
    this.state.uiFlags.hudDirty = true;
    this.eventBus?.emit('BUILD_MODE_CHANGED', { active: bm.active, selectedBuildingId: bm.selectedBuildingId });
    return { ok: true, active: bm.active };
  }

  selectBuilding(buildingId) {
    if (!getBuildingDef(buildingId)) return { ok: false, reason: 'UNKNOWN_BUILDING' };
    this.state.base.buildMode.selectedBuildingId = buildingId;
    this.updateBuildCursor(this.state.base.buildMode.cursorTileX, this.state.base.buildMode.cursorTileY);
    this.state.uiFlags.buildDirty = true;
    return { ok: true };
  }

  updateBuildCursor(explicitTileX = null, explicitTileY = null) {
    const bm = this.state.base.buildMode;
    let tx = explicitTileX;
    let ty = explicitTileY;

    if (typeof tx !== 'number' || typeof ty !== 'number') {
      const p = this.state.player;
      const offset = FACING_OFFSETS[p.facing] || FACING_OFFSETS.s;
      const ahead = this.worldToTile(p.x + offset.x * 62, p.y + offset.y * 62);
      tx = ahead.tileX;
      ty = ahead.tileY;
    }

    const check = this.canPlaceStructure(bm.selectedBuildingId, tx, ty);
    const changed =
      bm.cursorTileX !== tx ||
      bm.cursorTileY !== ty ||
      bm.isValid !== check.valid ||
      bm.invalidReason !== check.reason;

    bm.cursorTileX = tx;
    bm.cursorTileY = ty;
    bm.isValid = check.valid;
    bm.invalidReason = check.reason;
    if (changed) {
      this.state.uiFlags.buildDirty = true;
    }
    return check;
  }

  placeStructure(buildingId = this.state.base.buildMode.selectedBuildingId, tileX = this.state.base.buildMode.cursorTileX, tileY = this.state.base.buildMode.cursorTileY) {
    const check = this.canPlaceStructure(buildingId, tileX, tileY);
    if (!check.valid) {
      this.eventBus?.emit('BUILD_REJECTED', { reason: check.reason, buildingId, tileX, tileY });
      return { ok: false, reason: check.reason };
    }

    const def = getBuildingDef(buildingId);
    // Konsumsi bahan (prioritaskan kualitas terendah terlebih dahulu agar bahan langka tidak terpakai sia-sia)
    for (let c = 0; c < def.cost.length; c += 1) {
      const req = def.cost[c];
      let remaining = req.qty;
      const candidates = this.inventory
        .getBagItems()
        .filter((it) => req.acceptedCategories.includes(it.category))
        .sort((a, b) => (a.qualityTier || 1) - (b.qualityTier || 1));

      for (let i = 0; i < candidates.length && remaining > 0; i += 1) {
        const stack = candidates[i];
        const take = Math.min(stack.quantity, remaining);
        this.inventory.removeQuantity(stack.instanceId, take);
        remaining -= take;
      }
    }

    const structureId = generateInstanceId('str');
    const record = {
      structureId,
      buildingId: def.id,
      layer: def.layer,
      tileX,
      tileY,
      tileKey: `${def.layer}_${tileX}_${tileY}`,
      x: check.worldX,
      y: check.worldY,
      state: { isOpen: false },
      createdAt: Date.now(),
    };

    this.state.base.structures.set(structureId, record);
    this._registerStructureInGrid(record);

    this.state.dirtyStores.baseStructures = true;
    this.state.dirtyStores.inventory = true;
    this.state.uiFlags.buildDirty = true;
    this.state.uiFlags.hudDirty = true;

    this.updateBuildCursor(tileX, tileY);
    this.eventBus?.emit('STRUCTURE_PLACED', { structure: record, def });
    return { ok: true, structure: record };
  }

  demolishAtTile(tileX = this.state.base.buildMode.cursorTileX, tileY = this.state.base.buildMode.cursorTileY) {
    const objStr = this.getStructureAt(tileX, tileY, 'object');
    const target = objStr || this.getStructureAt(tileX, tileY, 'floor');
    if (!target) {
      return { ok: false, reason: 'NOTHING_TO_DEMOLISH' };
    }

    if (target.layer === 'floor' && objStr) {
      this.eventBus?.emit('BUILD_REJECTED', { reason: 'DEMOLISH_HAS_OBJECT' });
      return { ok: false, reason: 'DEMOLISH_HAS_OBJECT' };
    }

    // Tolak pembongkaran jika lantai hendak dibongkar sementara objek butuh lantai
    if (target.layer === 'floor') {
      const aboveObj = this.getStructureAt(tileX, tileY, 'object');
      if (aboveObj) {
        this.eventBus?.emit('BUILD_REJECTED', { reason: 'DEMOLISH_HAS_OBJECT' });
        return { ok: false, reason: 'DEMOLISH_HAS_OBJECT' };
      }
    }

    const def = getBuildingDef(target.buildingId);
    if (def?.category === 'storage') {
      const chestItems = this.getChestItems(target.structureId);
      if (chestItems.length > 0) {
        this.eventBus?.emit('BUILD_REJECTED', { reason: 'CHEST_NOT_EMPTY' });
        return { ok: false, reason: 'CHEST_NOT_EMPTY' };
      }
    }

    this.spatialGrid.remove(target.structureId);
    this.state.base.structures.delete(target.structureId);
    if (this.state.player.nearbyStructure?.structureId === target.structureId) {
      this.state.player.nearbyStructure = null;
      this.state.uiFlags.hudDirty = true;
    }

    if (def?.refundMaterialId && def.refundQty > 0) {
      this.inventory.addItem(
        createMaterialInstance(def.refundMaterialId, { quantity: def.refundQty })
      );
    }

    this.state.dirtyStores.baseStructures = true;
    this.state.uiFlags.buildDirty = true;
    this.updateBuildCursor(tileX, tileY);
    this.eventBus?.emit('STRUCTURE_REMOVED', { structureId: target.structureId, tileX, tileY });
    return { ok: true, removed: target };
  }

  toggleDoor(structureId) {
    const str = this.state.base.structures.get(structureId);
    if (!str) return { ok: false, reason: 'NOT_FOUND' };
    const def = getBuildingDef(str.buildingId);
    if (!def || def.category !== 'door') {
      return { ok: false, reason: 'NOT_A_DOOR' };
    }

    str.state = str.state || { isOpen: false };
    const nextIsOpen = !str.state.isOpen;
    if (!nextIsOpen) {
      const p = this.state.player;
      if (Math.abs(p.x - str.x) < 34 && Math.abs(p.y - str.y) < 34) {
        this.eventBus?.emit('BUILD_REJECTED', { reason: 'BLOCKED_BY_PLAYER', structureId });
        return { ok: false, reason: 'BLOCKED_BY_PLAYER' };
      }
    }
    str.state.isOpen = nextIsOpen;
    this._registerStructureInGrid(str);

    this.state.dirtyStores.baseStructures = true;
    this.state.uiFlags.hudDirty = true;
    this.eventBus?.emit('STRUCTURE_UPDATED', { structure: str });
    return { ok: true, isOpen: str.state.isOpen, structure: str };
  }

  getChestItems(structureId) {
    const containerId = `chest_${structureId}`;
    return this.state.inventory.items.filter((it) => it.containerId === containerId);
  }

  depositToChest(structureId, instanceId, qty = 1) {
    const str = this.state.base.structures.get(structureId);
    if (!str) return { ok: false, reason: 'CHEST_NOT_FOUND' };
    const def = getBuildingDef(str.buildingId);
    if (!def || def.category !== 'storage') return { ok: false, reason: 'NOT_STORAGE' };

    const srcItem = this.state.inventory.items.find(
      (it) => it.instanceId === instanceId && it.containerId === 'player_bag'
    );
    if (!srcItem) return { ok: false, reason: 'ITEM_NOT_FOUND' };

    const containerId = `chest_${structureId}`;
    const chestItems = this.getChestItems(structureId);
    const maxSlots = def.storageSlots || 16;
    const transferQty = Math.min(srcItem.quantity, Math.max(1, qty));

    // 1. Gabungkan ke stack identik yang sudah ada di dalam peti
    let remaining = transferQty;
    let movedTotal = 0;
    if (srcItem.stackMax > 1) {
      for (let i = 0; i < chestItems.length && remaining > 0; i += 1) {
        const slotItem = chestItems[i];
        if (slotItem.signatureHash !== srcItem.signatureHash) continue;
        if (slotItem.quantity >= slotItem.stackMax) continue;
        const space = slotItem.stackMax - slotItem.quantity;
        const moved = Math.min(space, remaining);
        slotItem.quantity += moved;
        srcItem.quantity -= moved;
        remaining -= moved;
        movedTotal += moved;
      }
    }

    // 2. Masukkan sisa ke slot peti kosong
    if (remaining > 0) {
      if (chestItems.length >= maxSlots) {
        if (movedTotal === 0) {
          this.eventBus?.emit('CHEST_FULL', { structureId });
          return { ok: false, reason: 'CHEST_FULL' };
        }
      } else {
        const usedSlotIndices = new Set(chestItems.map((it) => it.slotIndex));
        let freeSlot = 0;
        while (usedSlotIndices.has(freeSlot)) freeSlot += 1;

        const moveAllRemaining = remaining >= srcItem.quantity;
        const movedItem = {
          ...srcItem,
          instanceId: moveAllRemaining ? srcItem.instanceId : generateInstanceId('itm'),
          containerId,
          slotIndex: freeSlot,
          quantity: remaining,
          activeAttributes: Array.isArray(srcItem.activeAttributes)
            ? [...srcItem.activeAttributes]
            : undefined,
          attributes: { ...srcItem.attributes },
          traits: [...(srcItem.traits || [])],
          derivedStats: srcItem.derivedStats ? { ...srcItem.derivedStats } : undefined,
          consumableStats: srcItem.consumableStats ? { ...srcItem.consumableStats } : null,
        };

        srcItem.quantity -= remaining;
        movedTotal += remaining;
        remaining = 0;

        if (moveAllRemaining) {
          const idx = this.state.inventory.items.indexOf(srcItem);
          if (idx !== -1) this.state.inventory.items.splice(idx, 1);
        }
        this.state.inventory.items.push(movedItem);
      }
    }

    // Hapus stack dari Tas jika seluruh unit telah berpindah ke stack peti yang ada
    if (srcItem.quantity <= 0) {
      const idx = this.state.inventory.items.indexOf(srcItem);
      if (idx !== -1) this.state.inventory.items.splice(idx, 1);
    }

    if (movedTotal > 0) {
      this.inventory._markChanged();
      this.eventBus?.emit('CHEST_CHANGED', { structureId });
    }
    return { ok: true, movedQty: movedTotal };
  }

  withdrawFromChest(structureId, instanceId, qty = 1) {
    const containerId = `chest_${structureId}`;
    const chestItem = this.state.inventory.items.find(
      (it) => it.instanceId === instanceId && it.containerId === containerId
    );
    if (!chestItem) return { ok: false, reason: 'ITEM_NOT_FOUND' };

    const takeQty = Math.min(chestItem.quantity, Math.max(1, qty));
    const cloneForBag = {
      ...chestItem,
      instanceId: takeQty === chestItem.quantity ? chestItem.instanceId : generateInstanceId('itm'),
      quantity: takeQty,
      activeAttributes: Array.isArray(chestItem.activeAttributes)
        ? [...chestItem.activeAttributes]
        : undefined,
      attributes: { ...chestItem.attributes },
      traits: [...(chestItem.traits || [])],
      derivedStats: chestItem.derivedStats ? { ...chestItem.derivedStats } : undefined,
      consumableStats: chestItem.consumableStats ? { ...chestItem.consumableStats } : null,
    };

    const addRes = this.inventory.addItem(cloneForBag);
    if (addRes.addedQty <= 0) {
      return { ok: false, reason: 'BAG_FULL' };
    }

    if (addRes.addedQty >= chestItem.quantity) {
      const idx = this.state.inventory.items.indexOf(chestItem);
      if (idx !== -1) this.state.inventory.items.splice(idx, 1);
    } else {
      chestItem.quantity -= addRes.addedQty;
    }

    this.inventory._markChanged();
    this.eventBus?.emit('CHEST_CHANGED', { structureId });
    return { ok: true, movedQty: addRes.addedQty, overflowQty: addRes.overflowQty };
  }

  syncStructuresToSpatialGrid() {
    if (!this.state.world.activeChunks.has(this._baseChunkKey)) return;
    for (const str of this.state.base.structures.values()) {
      this._registerStructureInGrid(str);
    }
  }

  _registerStructureInGrid(str) {
    if (!str || str.layer === 'floor') return;
    const def = getBuildingDef(str.buildingId);
    if (!def) return;
    const isSolid = def.category === 'door' ? !str.state?.isOpen : Boolean(def.blocksMovement);
    this.spatialGrid.remove(str.structureId);
    this.spatialGrid.insert({
      id: str.structureId,
      kind: 'base_structure',
      structureId: str.structureId,
      buildingId: def.id,
      category: def.category,
      stationType: def.stationType || null,
      x: str.x,
      y: str.y,
      radius: def.colliderRadius || 20,
      solid: isSolid,
      isOpen: Boolean(str.state?.isOpen),
    });
  }

  destroy() {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]();
    }
    this._unsubs = [];
  }
}
