import {
  computeAttributeSignatureHash,
  normalizeAttributes,
} from '../core/AttributeUtils.js';
import { MATERIAL_DOMAINS, getMaterialById } from '../data/materials.js';
import { getItemTemplateById } from '../data/items.js';

export function serializePlayerState(player) {
  return {
    id: player.id,
    worldX: Math.round(player.x * 100) / 100,
    worldY: Math.round(player.y * 100) / 100,
    facing: player.facing,
    hp: Math.round(player.hp),
    maxHp: player.maxHp,
    stamina: Math.round(player.stamina),
    maxStamina: player.maxStamina,
    wellFedUntilMs: player.wellFedUntilMs || 0,
    wellFedHpRegen: player.wellFedHpRegen || 2,
    wellFedStaminaPct: player.wellFedStaminaPct || 20,
    level: player.level || 1,
    xp: player.xp || 0,
    xpToNext: player.xpToNext || 100,
    craftLevel: player.craftLevel || 0,
    equipment: { ...player.equipment },
    derivedStats: player.derivedStats ? { ...player.derivedStats } : undefined,
    updatedAt: Date.now(),
  };
}

export function hydratePlayerState(targetPlayer, record) {
  if (!record) return;
  if (typeof record.worldX === 'number') {
    targetPlayer.x = record.worldX;
    targetPlayer.prevX = record.worldX;
  }
  if (typeof record.worldY === 'number') {
    targetPlayer.y = record.worldY;
    targetPlayer.prevY = record.worldY;
  }
  if (record.facing) targetPlayer.facing = record.facing;
  if (typeof record.hp === 'number') targetPlayer.hp = record.hp;
  if (typeof record.maxHp === 'number') targetPlayer.maxHp = record.maxHp;
  if (typeof record.stamina === 'number') targetPlayer.stamina = record.stamina;
  if (typeof record.maxStamina === 'number') targetPlayer.maxStamina = record.maxStamina;
  if (typeof record.wellFedUntilMs === 'number') targetPlayer.wellFedUntilMs = record.wellFedUntilMs;
  if (typeof record.wellFedHpRegen === 'number') targetPlayer.wellFedHpRegen = record.wellFedHpRegen;
  if (typeof record.wellFedStaminaPct === 'number') targetPlayer.wellFedStaminaPct = record.wellFedStaminaPct;
  if (typeof record.level === 'number') targetPlayer.level = Math.max(1, record.level);
  if (typeof record.xp === 'number') targetPlayer.xp = Math.max(0, record.xp);
  if (typeof record.xpToNext === 'number') targetPlayer.xpToNext = Math.max(50, record.xpToNext);
  if (typeof record.craftLevel === 'number') targetPlayer.craftLevel = record.craftLevel;
  if (record.equipment) {
    targetPlayer.equipment = { ...targetPlayer.equipment, ...record.equipment };
  }
  if (record.derivedStats) {
    targetPlayer.derivedStats = { ...targetPlayer.derivedStats, ...record.derivedStats };
  }
}

export function serializeInventoryItems(items) {
  return items.map((it) => ({
    instanceId: it.instanceId,
    containerId: it.containerId,
    slotIndex: it.slotIndex,
    templateId: it.templateId,
    nameId: it.nameId,
    descriptionId: it.descriptionId,
    itemType: it.itemType,
    category: it.category,
    attributeDomain: it.attributeDomain || null,
    activeAttributes: Array.isArray(it.activeAttributes) ? [...it.activeAttributes] : null,
    tags: it.tags ? [...it.tags] : [],
    toolType: it.toolType || null,
    toolTier: it.toolTier || 0,
    weaponSubtype: it.weaponSubtype || null,
    rangePx: it.rangePx || null,
    equipSlot: it.equipSlot || null,
    qualityTier: it.qualityTier || 1,
    quantity: it.quantity,
    stackMax: it.stackMax,
    durability: it.durability,
    maxDurability: it.maxDurability,
    attributes: { ...it.attributes },
    traits: [...(it.traits || [])],
    derivedStats: it.derivedStats ? { ...it.derivedStats } : null,
    consumableStats: it.consumableStats ? { ...it.consumableStats } : null,
    ammoStats: it.ammoStats ? { ...it.ammoStats } : null,
    iconKey: it.iconKey,
    signatureHash: it.signatureHash,
  }));
}

export function hydrateInventoryItems(records) {
  if (!Array.isArray(records)) return [];
  return records
    .filter((rec) => rec && rec.instanceId && rec.templateId)
    .map((rec) => {
      const matDef = getMaterialById(rec.templateId);
      let attributeDomain =
        rec.attributeDomain && MATERIAL_DOMAINS[rec.attributeDomain]
          ? rec.attributeDomain
          : matDef?.attributeDomain || null;

      let activeAttributes = null;
      if (Array.isArray(rec.activeAttributes) && rec.activeAttributes.length > 0) {
        activeAttributes = [...rec.activeAttributes];
      } else if (attributeDomain && MATERIAL_DOMAINS[attributeDomain]) {
        activeAttributes = [...MATERIAL_DOMAINS[attributeDomain].activeAttributes];
      } else if (matDef?.activeAttributes) {
        activeAttributes = [...matDef.activeAttributes];
      }

      const attributes = normalizeAttributes(rec.attributes || {});
      const traits = Array.isArray(rec.traits) ? [...rec.traits] : [];
      const qualityTier = rec.qualityTier || 1;

      const itemDef = rec.itemType === 'equipment' ? getItemTemplateById(rec.templateId) : null;
      return {
        ...rec,
        attributeDomain,
        activeAttributes,
        tags: Array.isArray(rec.tags) ? [...rec.tags] : matDef ? [...matDef.tags] : [],
        weaponSubtype: rec.weaponSubtype || itemDef?.weaponSubtype || null,
        rangePx: rec.rangePx || itemDef?.rangePx || null,
        attributes,
        traits,
        derivedStats: rec.derivedStats ? { ...rec.derivedStats } : undefined,
        consumableStats: rec.consumableStats ? { ...rec.consumableStats } : null,
        ammoStats: rec.ammoStats ? { ...rec.ammoStats } : matDef?.ammoStats ? { ...matDef.ammoStats } : null,
        signatureHash:
          rec.signatureHash ||
          computeAttributeSignatureHash(rec.templateId, attributes, traits, qualityTier),
      };
    });
}

export function hydrateChunkDelta(rec) {
  if (!rec || !rec.chunkKey) return null;
  const normalizedNodes = {};
  if (rec.depletedNodes && typeof rec.depletedNodes === 'object') {
    for (const [nodeId, rawEntry] of Object.entries(rec.depletedNodes)) {
      if (typeof rawEntry === 'number') {
        normalizedNodes[nodeId] = { respawnAt: rawEntry };
      } else if (rawEntry && typeof rawEntry === 'object') {
        const entry = {};
        if (typeof rawEntry.respawnAt === 'number' && rawEntry.respawnAt > 0) {
          entry.respawnAt = rawEntry.respawnAt;
        }
        if (rawEntry.charges && typeof rawEntry.charges === 'object') {
          const chargesCopy = {};
          for (const [actId, ch] of Object.entries(rawEntry.charges)) {
            if (typeof ch === 'number') {
              chargesCopy[actId] = { remaining: ch, respawnAt: 0 };
            } else if (ch && typeof ch === 'object') {
              chargesCopy[actId] = {
                remaining: Number(ch.remaining) || 0,
                respawnAt: Number(ch.respawnAt) || 0,
              };
            }
          }
          if (Object.keys(chargesCopy).length > 0) {
            entry.charges = chargesCopy;
          }
        }
        if (entry.respawnAt || entry.charges) {
          normalizedNodes[nodeId] = entry;
        }
      }
    }
  }
  return {
    chunkKey: rec.chunkKey,
    zoneId: rec.zoneId,
    cx: rec.cx,
    cy: rec.cy,
    depletedNodes: normalizedNodes,
    updatedAt: rec.updatedAt || Date.now(),
  };
}

export function serializeChunkDelta(delta) {
  const hydrated = hydrateChunkDelta(delta);
  return {
    chunkKey: delta.chunkKey,
    zoneId: delta.zoneId,
    cx: delta.cx,
    cy: delta.cy,
    depletedNodes: hydrated ? hydrated.depletedNodes : {},
    updatedAt: Date.now(),
  };
}

export function serializeBaseStructures(structuresMap) {
  const list = [];
  for (const str of structuresMap.values()) {
    list.push({
      structureId: str.structureId,
      buildingId: str.buildingId,
      layer: str.layer,
      tileX: str.tileX,
      tileY: str.tileY,
      tileKey: str.tileKey,
      x: str.x,
      y: str.y,
      state: str.state ? { ...str.state } : { isOpen: false },
      createdAt: str.createdAt || Date.now(),
    });
  }
  return list;
}

export function hydrateBaseStructures(targetMap, records) {
  targetMap.clear();
  if (!Array.isArray(records)) return;
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (!rec || !rec.structureId || !rec.buildingId) continue;
    targetMap.set(rec.structureId, {
      structureId: rec.structureId,
      buildingId: rec.buildingId,
      layer: rec.layer || (rec.buildingId === 'bld_wooden_floor' ? 'floor' : 'object'),
      tileX: rec.tileX,
      tileY: rec.tileY,
      tileKey: rec.tileKey || `${rec.layer || 'object'}_${rec.tileX}_${rec.tileY}`,
      x: rec.x,
      y: rec.y,
      state: rec.state ? { ...rec.state } : { isOpen: false },
      createdAt: rec.createdAt || Date.now(),
    });
  }
}
