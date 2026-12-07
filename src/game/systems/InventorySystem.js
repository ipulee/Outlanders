import {
  createEquipmentInstance,
  createMaterialInstance,
  generateInstanceId,
} from '../core/AttributeUtils.js';

export class InventorySystem {
  constructor(gameState, eventBus) {
    this.state = gameState;
    this.eventBus = eventBus;
  }

  seedStarterInventory() {
    if (this.state.inventory.items.length > 0) return;

    this.addItem(createEquipmentInstance('tool_stone_axe'));
    this.addItem(createEquipmentInstance('tool_stone_pickaxe'));
    this.addItem(createMaterialInstance('mat_berry', { quantity: 3 }));
  }

  getBagItems() {
    return this.state.inventory.items.filter((it) => it.containerId === 'player_bag');
  }

  getUsedSlotCount() {
    return this.getBagItems().length;
  }

  findFreeSlotIndex() {
    const used = new Set();
    const bagItems = this.getBagItems();
    for (let i = 0; i < bagItems.length; i += 1) {
      used.add(bagItems[i].slotIndex);
    }
    for (let s = 0; s < this.state.inventory.capacity; s += 1) {
      if (!used.has(s)) return s;
    }
    return -1;
  }

  addItem(itemInstance) {
    let remaining = itemInstance.quantity;
    let addedQty = 0;

    // 1. Attribute-aware stacking: only merge into existing slot with identical signatureHash
    if (itemInstance.stackMax > 1) {
      const items = this.state.inventory.items;
      for (let i = 0; i < items.length && remaining > 0; i += 1) {
        const slotItem = items[i];
        if (slotItem.containerId !== 'player_bag') continue;
        if (slotItem.signatureHash !== itemInstance.signatureHash) continue;
        if (slotItem.quantity >= slotItem.stackMax) continue;

        const space = slotItem.stackMax - slotItem.quantity;
        const transfer = Math.min(space, remaining);
        slotItem.quantity += transfer;
        remaining -= transfer;
        addedQty += transfer;
      }
    }

    // 2. Place remaining into empty slots
    while (remaining > 0) {
      const freeSlot = this.findFreeSlotIndex();
      if (freeSlot === -1) break;

      const chunkQty = Math.min(itemInstance.stackMax, remaining);
      const clone = {
        ...itemInstance,
        instanceId: addedQty === 0 && remaining === itemInstance.quantity
          ? itemInstance.instanceId
          : generateInstanceId('itm'),
        containerId: 'player_bag',
        slotIndex: freeSlot,
        quantity: chunkQty,
        activeAttributes: Array.isArray(itemInstance.activeAttributes)
          ? [...itemInstance.activeAttributes]
          : undefined,
        attributes: { ...itemInstance.attributes },
        traits: [...itemInstance.traits],
        derivedStats: itemInstance.derivedStats ? { ...itemInstance.derivedStats } : undefined,
        consumableStats: itemInstance.consumableStats ? { ...itemInstance.consumableStats } : null,
      };
      this.state.inventory.items.push(clone);
      remaining -= chunkQty;
      addedQty += chunkQty;
    }

    if (addedQty > 0) {
      this._markChanged();
    }

    return {
      addedQty,
      overflowQty: remaining,
    };
  }

  removeQuantity(instanceId, qtyToRemove = 1) {
    const idx = this.state.inventory.items.findIndex((it) => it.instanceId === instanceId);
    if (idx === -1) return { ok: false, reason: 'NOT_FOUND' };

    const item = this.state.inventory.items[idx];
    if (qtyToRemove >= item.quantity) {
      this.state.inventory.items.splice(idx, 1);
    } else {
      item.quantity -= qtyToRemove;
    }

    this._markChanged();
    return { ok: true };
  }

  useItem(instanceId, nowMs = Date.now()) {
    const item = this.state.inventory.items.find(
      (it) => it.instanceId === instanceId && it.containerId === 'player_bag'
    );
    if (!item) return { ok: false, reason: 'NOT_FOUND' };
    if (item.itemType !== 'consumable' || !item.consumableStats) {
      return { ok: false, reason: 'NOT_CONSUMABLE' };
    }

    const p = this.state.player;
    const purity = item.attributes?.kemurnian || 0;
    const healAmount =
      typeof item.derivedStats?.healHp === 'number'
        ? item.derivedStats.healHp
        : Math.round(item.consumableStats.healHp * (1 + purity * 0.01));
    const durationSec =
      typeof item.derivedStats?.wellFedDurationSec === 'number'
        ? item.derivedStats.wellFedDurationSec
        : Math.round(item.consumableStats.wellFedDurationSec * (1 + purity * 0.008));

    p.hp = Math.min(p.maxHp, p.hp + healAmount);
    p.wellFedUntilMs = Math.max(p.wellFedUntilMs, nowMs) + durationSec * 1000;
    p.wellFedHpRegen = item.consumableStats.hpRegenPer5Sec || 2;
    p.wellFedStaminaPct = item.consumableStats.staminaRegenBonusPct || 20;
    this.state.uiFlags.hudDirty = true;
    this.state.dirtyStores.player = true;

    this.removeQuantity(instanceId, 1);
    this.eventBus.emit('ITEM_USED', {
      templateId: item.templateId,
      healAmount,
      durationSec,
    });
    return { ok: true, healAmount, durationSec };
  }

  getBestToolForType(toolType) {
    // 1. Prioritaskan Smart Tool Slot yang terpasang di Equipment
    const equipSlotKey = toolType === 'axe' ? 'tool_axe' : toolType === 'pickaxe' ? 'tool_pickaxe' : null;
    if (equipSlotKey) {
      const equippedId = this.state.player.equipment?.[equipSlotKey];
      if (equippedId) {
        const equippedTool = this.state.inventory.items.find(
          (it) => it.instanceId === equippedId && it.containerId === 'equipped'
        );
        if (equippedTool && equippedTool.toolType === toolType && (equippedTool.durability === null || equippedTool.durability > 0)) {
          return equippedTool;
        }
      }
    }

    // 2. Fallback: cari alat terbaik di dalam Tas pemain
    let best = null;
    for (let i = 0; i < this.state.inventory.items.length; i += 1) {
      const it = this.state.inventory.items[i];
      if (it.containerId !== 'player_bag') continue;
      if (it.itemType !== 'equipment' || it.toolType !== toolType) continue;
      if (it.durability !== null && it.durability <= 0) continue;
      if (!best || it.toolTier > best.toolTier) {
        best = it;
      }
    }
    return best;
  }

  damageToolDurability(instanceId, amount = 1) {
    const item = this.state.inventory.items.find((it) => it.instanceId === instanceId);
    if (!item || typeof item.durability !== 'number') return;
    item.durability = Math.max(0, item.durability - amount);
    if (item.durability === 0) {
      if (item.containerId === 'equipped' && item.equipSlot && this.state.player.equipment?.[item.equipSlot] === instanceId) {
        this.state.player.equipment[item.equipSlot] = null;
        this.state.dirtyStores.player = true;
        this.eventBus.emit('EQUIPMENT_CHANGED', { slotId: item.equipSlot, equippedId: null });
      }
      this.removeQuantity(instanceId, 1);
    } else {
      this._markChanged();
    }
  }

  getFilteredAndSorted(filterTab = this.state.inventory.filterTab, sortMode = this.state.inventory.sortMode) {
    const items = this.getBagItems().filter((it) => {
      if (filterTab === 'all') return true;
      if (filterTab === 'material') return it.itemType === 'material';
      if (filterTab === 'gear') return it.itemType === 'equipment';
      if (filterTab === 'consumable') return it.itemType === 'consumable';
      return true;
    });

    items.sort((a, b) => {
      if (sortMode === 'name') {
        return a.nameId.localeCompare(b.nameId, 'id');
      }
      if (sortMode === 'quality') {
        if (b.qualityTier !== a.qualityTier) return b.qualityTier - a.qualityTier;
        return a.nameId.localeCompare(b.nameId, 'id');
      }
      // Default: category -> name -> quality
      const order = { equipment: 0, consumable: 1, material: 2 };
      const oa = order[a.itemType] ?? 3;
      const ob = order[b.itemType] ?? 3;
      if (oa !== ob) return oa - ob;
      const cmp = a.nameId.localeCompare(b.nameId, 'id');
      if (cmp !== 0) return cmp;
      return b.qualityTier - a.qualityTier;
    });

    return items;
  }

  _markChanged() {
    this.state.uiFlags.inventoryDirty = true;
    this.state.uiFlags.hudDirty = true;
    this.state.dirtyStores.inventory = true;
    this.eventBus.emit('INVENTORY_CHANGED', {
      usedSlots: this.getUsedSlotCount(),
      capacity: this.state.inventory.capacity,
    });
  }
}
