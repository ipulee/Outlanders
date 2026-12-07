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
  if (typeof record.worldX === 'number') targetPlayer.x = record.worldX;
  if (typeof record.worldY === 'number') targetPlayer.y = record.worldY;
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
    tags: it.tags ? [...it.tags] : [],
    toolType: it.toolType || null,
    toolTier: it.toolTier || 0,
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
    iconKey: it.iconKey,
    signatureHash: it.signatureHash,
  }));
}

export function serializeChunkDelta(delta) {
  return {
    chunkKey: delta.chunkKey,
    zoneId: delta.zoneId,
    cx: delta.cx,
    cy: delta.cy,
    depletedNodes: { ...delta.depletedNodes },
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
