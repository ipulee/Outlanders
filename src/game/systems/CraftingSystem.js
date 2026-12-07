import {
  computeAttributeSignatureHash,
  createEquipmentInstance,
  createMaterialInstance,
  generateInstanceId,
} from '../core/AttributeUtils.js';
import { getBuildingDef } from '../data/buildings.js';
import { getItemTemplateById } from '../data/items.js';
import { CRAFTING_STATIONS, getRecipeById } from '../data/recipes.js';
import {
  calculateCraftPreview,
  isItemEligibleForSlot,
} from './InheritanceEngine.js';

export class CraftingSystem {
  constructor(gameState, inventorySystem, eventBus) {
    this.state = gameState;
    this.inventory = inventorySystem;
    this.eventBus = eventBus;
  }

  canCraftAtStation(stationId) {
    const station = CRAFTING_STATIONS[stationId];
    if (!station) return false;
    if (!station.requiresBase) return true;
    if (this.state.player.zoneId !== 'homestead_base') return false;
    if (stationId === 'hand') return true;

    const structures = this.state.base?.structures;
    if (!structures || structures.size === 0) return false;
    for (const str of structures.values()) {
      const def = getBuildingDef(str.buildingId);
      if (def?.stationType === stationId || str.stationType === stationId) {
        return true;
      }
    }
    return false;
  }

  getEligibleBagStacks(slotDef) {
    const bagItems = this.inventory.getBagItems();
    return bagItems.filter((it) => isItemEligibleForSlot(it, slotDef));
  }

  /**
   * Mengisi slot resep secara otomatis dari Tas tanpa mengalokasikan unit yang sama dua kali.
   */
  autoAssignSlots(recipe, preferredSelectionMap = null) {
    const bagItems = this.inventory.getBagItems();
    const remainingQtyById = new Map();
    for (let i = 0; i < bagItems.length; i += 1) {
      remainingQtyById.set(bagItems[i].instanceId, bagItems[i].quantity);
    }

    const assignments = [];

    for (let s = 0; s < recipe.slots.length; s += 1) {
      const slotDef = recipe.slots[s];
      const selections = [];
      let needed = slotDef.requiredQty;

      // 1. Hormati pilihan manual pengguna terlebih dahulu jika valid & cukup
      const preferredList = preferredSelectionMap?.[slotDef.slotId] || [];
      for (let p = 0; p < preferredList.length && needed > 0; p += 1) {
        const pref = preferredList[p];
        const item = bagItems.find((it) => it.instanceId === pref.instanceId);
        if (!item || !isItemEligibleForSlot(item, slotDef)) continue;
        const avail = remainingQtyById.get(item.instanceId) || 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, Math.max(1, pref.qty || needed), needed);
        selections.push({ item, qty: take });
        remainingQtyById.set(item.instanceId, avail - take);
        needed -= take;
      }

      // 2. Lengkapi sisa kebutuhan slot dari stok Tas yang tersedia
      if (needed > 0) {
        const isFuelSlot = slotDef.role === 'KATALIS_PEMBAKAR';
        const candidates = bagItems
          .filter(
            (it) =>
              isItemEligibleForSlot(it, slotDef) &&
              (remainingQtyById.get(it.instanceId) || 0) > 0
          )
          .sort((a, b) => {
            if (isFuelSlot) {
              const aFuel = a.category === 'fuel' ? 0 : 1;
              const bFuel = b.category === 'fuel' ? 0 : 1;
              if (aFuel !== bFuel) return aFuel - bFuel;
              if ((a.qualityTier || 1) !== (b.qualityTier || 1)) {
                return (a.qualityTier || 1) - (b.qualityTier || 1);
              }
            } else if ((b.qualityTier || 1) !== (a.qualityTier || 1)) {
              return (b.qualityTier || 1) - (a.qualityTier || 1);
            }
            return (b.quantity || 0) - (a.quantity || 0);
          });

        for (let c = 0; c < candidates.length && needed > 0; c += 1) {
          const item = candidates[c];
          const avail = remainingQtyById.get(item.instanceId) || 0;
          if (avail <= 0) continue;
          const take = Math.min(avail, needed);
          const existing = selections.find((sel) => sel.item.instanceId === item.instanceId);
          if (existing) {
            existing.qty += take;
          } else {
            selections.push({ item, qty: take });
          }
          remainingQtyById.set(item.instanceId, avail - take);
          needed -= take;
        }
      }

      assignments.push({
        slotId: slotDef.slotId,
        selections,
      });
    }

    return assignments;
  }

  getRecipePreview(recipeId, slotSelectionsBySlotId = null, autoFill = true) {
    const recipe = getRecipeById(recipeId);
    if (!recipe) return null;

    let assignments;
    if (autoFill) {
      assignments = this.autoAssignSlots(recipe, slotSelectionsBySlotId);
    } else {
      const bagItems = this.inventory.getBagItems();
      const remainingQtyById = new Map();
      for (let i = 0; i < bagItems.length; i += 1) {
        remainingQtyById.set(bagItems[i].instanceId, bagItems[i].quantity);
      }

      assignments = recipe.slots.map((slotDef) => {
        const list = slotSelectionsBySlotId?.[slotDef.slotId] || [];
        const selections = [];
        for (let i = 0; i < list.length; i += 1) {
          const entry = list[i];
          const item = bagItems.find((it) => it.instanceId === entry.instanceId);
          if (!item || !isItemEligibleForSlot(item, slotDef) || entry.qty <= 0) continue;
          const avail = remainingQtyById.get(item.instanceId) || 0;
          if (avail <= 0) continue;
          const take = Math.min(avail, entry.qty);
          selections.push({ item, qty: take });
          remainingQtyById.set(item.instanceId, avail - take);
        }
        return { slotId: slotDef.slotId, selections };
      });
    }

    const craftLevel = this.state.player.craftLevel || 0;
    const preview = calculateCraftPreview(recipe, assignments, { craftLevel });
    return {
      ...preview,
      stationAvailable: this.canCraftAtStation(recipe.station),
      assignments,
    };
  }

  craft(recipeId, slotSelectionsBySlotId = null, options = {}) {
    const recipe = getRecipeById(recipeId);
    if (!recipe) return { ok: false, reason: 'UNKNOWN_RECIPE' };

    if ((this.state.player.level || 1) < (recipe.unlockLevel || 1)) {
      this.eventBus.emit('CRAFT_REJECTED', {
        reason: 'LEVEL_TOO_LOW',
        requiredLevel: recipe.unlockLevel || 1,
        recipeId,
      });
      return { ok: false, reason: 'LEVEL_TOO_LOW' };
    }

    if (!options.bypassStationCheck && !this.canCraftAtStation(recipe.station)) {
      this.eventBus.emit('CRAFT_REJECTED', {
        reason: 'STATION_REQUIRED',
        station: recipe.station,
        recipeId,
      });
      return { ok: false, reason: 'STATION_REQUIRED' };
    }

    const preview = this.getRecipePreview(
      recipeId,
      slotSelectionsBySlotId,
      options.autoFill !== false
    );
    if (!preview || !preview.isReady) {
      this.eventBus.emit('CRAFT_REJECTED', {
        reason: 'MISSING_MATERIALS',
        recipeId,
      });
      return { ok: false, reason: 'MISSING_MATERIALS' };
    }

    // Validasi ketersediaan stok agregat sebelum mengurangi Tas
    const consumeMap = new Map();
    for (let s = 0; s < preview.resolvedSlots.length; s += 1) {
      const sels = preview.resolvedSlots[s].selections;
      for (let i = 0; i < sels.length; i += 1) {
        const { item, qty } = sels[i];
        consumeMap.set(item.instanceId, (consumeMap.get(item.instanceId) || 0) + qty);
      }
    }

    let freedSlots = 0;
    const bagItems = this.inventory.getBagItems();
    for (const [instanceId, needQty] of consumeMap.entries()) {
      const item = bagItems.find((it) => it.instanceId === instanceId);
      if (!item || item.quantity < needQty) {
        return { ok: false, reason: 'INSUFFICIENT_STACK' };
      }
      if (item.quantity === needQty) {
        freedSlots += 1;
      }
    }

    // Pastikan ruang Tas mencukupi setelah memperhitungkan slot bahan yang habis terpakai
    const outInstance = this._buildCraftedOutputInstance(recipe, preview);
    const canStackExisting =
      outInstance.stackMax > 1 &&
      bagItems.some(
        (it) =>
          it.signatureHash === outInstance.signatureHash &&
          it.quantity + outInstance.quantity <= it.stackMax &&
          (consumeMap.get(it.instanceId) || 0) < it.quantity
      );

    const projectedUsedSlots = this.inventory.getUsedSlotCount() - freedSlots;
    if (!canStackExisting && projectedUsedSlots >= this.state.inventory.capacity) {
      this.eventBus.emit('CRAFT_REJECTED', { reason: 'BAG_FULL', recipeId });
      return { ok: false, reason: 'BAG_FULL' };
    }

    // Kurangi material secara deterministik
    for (const [instanceId, needQty] of consumeMap.entries()) {
      this.inventory.removeQuantity(instanceId, needQty);
    }

    const addRes = this.inventory.addItem(outInstance);

    this.eventBus.emit('CRAFT_COMPLETED', {
      recipeId: recipe.id,
      outputNameId: outInstance.nameId,
      quantity: outInstance.quantity,
      qualityTier: outInstance.qualityTier,
      traits: [...outInstance.traits],
      overflowQty: addRes.overflowQty,
    });

    return {
      ok: true,
      craftedItem: outInstance,
      preview,
      overflowQty: addRes.overflowQty,
    };
  }

  _buildCraftedOutputInstance(recipe, preview) {
    if (recipe.outputType === 'material') {
      return createMaterialInstance(recipe.outputTemplateId, {
        quantity: recipe.outputQty || 1,
        qualityTier: preview.qualityTier,
        attributes: preview.attributes,
        traits: preview.traits,
      });
    }

    if (recipe.outputType === 'consumable') {
      const def = getItemTemplateById(recipe.outputTemplateId);
      if (!def) {
        throw new Error(`Template konsumsi tidak ditemukan: ${recipe.outputTemplateId}`);
      }
      const traits = [...preview.traits].sort();
      return {
        instanceId: generateInstanceId('con'),
        containerId: 'player_bag',
        slotIndex: -1,
        templateId: def.id,
        nameId: def.nameId,
        descriptionId: def.descriptionId,
        itemType: 'consumable',
        category: 'consumable',
        tags: ['food', 'crafted_consumable'],
        qualityTier: preview.qualityTier,
        quantity: recipe.outputQty || 1,
        stackMax: def.stackMax || 20,
        durability: null,
        maxDurability: null,
        attributes: { ...preview.attributes },
        traits,
        consumableStats: { ...def.baseStats },
        derivedStats: { ...preview.derivedStats },
        iconKey: def.iconKey,
        signatureHash: computeAttributeSignatureHash(
          def.id,
          preview.attributes,
          traits,
          preview.qualityTier
        ),
      };
    }

    return createEquipmentInstance(recipe.outputTemplateId, {
      qualityTier: preview.qualityTier,
      attributes: preview.attributes,
      traits: preview.traits,
      maxDurability: preview.derivedStats.maxDurability,
      derivedStats: preview.derivedStats,
    });
  }
}
