import { GAME_CONFIG } from '../config/gameConfig.js';
import { round2 } from '../core/MathUtils.js';

export const EQUIPMENT_SLOTS = Object.freeze([
  { id: 'weapon', labelId: 'Senjata Utama' },
  { id: 'tool_axe', labelId: 'Kapak (Smart Tool)' },
  { id: 'tool_pickaxe', labelId: 'Beliung (Smart Tool)' },
  { id: 'head', labelId: 'Kepala' },
  { id: 'chest', labelId: 'Badan' },
  { id: 'feet', labelId: 'Kaki' },
  { id: 'backpack', labelId: 'Tas Ekstra' },
]);

export const BASE_BAG_CAPACITY = 20;

export class EquipmentSystem {
  constructor(gameState, inventorySystem, eventBus) {
    this.state = gameState;
    this.inventory = inventorySystem;
    this.eventBus = eventBus;
  }

  getEquippedItem(slotId) {
    const instanceId = this.state.player.equipment?.[slotId];
    if (!instanceId) return null;
    return (
      this.state.inventory.items.find(
        (it) => it.instanceId === instanceId && it.containerId === 'equipped'
      ) || null
    );
  }

  equipItem(instanceId) {
    const item = this.state.inventory.items.find(
      (it) => it.instanceId === instanceId && it.containerId === 'player_bag'
    );
    if (!item) return { ok: false, reason: 'NOT_FOUND' };
    if (item.itemType !== 'equipment' || !item.equipSlot) {
      return { ok: false, reason: 'NOT_EQUIPPABLE' };
    }

    const slotId = item.equipSlot;
    if (!Object.prototype.hasOwnProperty.call(this.state.player.equipment, slotId)) {
      return { ok: false, reason: 'INVALID_SLOT' };
    }

    const freedSlotIndex = item.slotIndex >= 0 ? item.slotIndex : this.inventory.findFreeSlotIndex();
    const prevEquipped = this.getEquippedItem(slotId);

    // Pindahkan item baru ke slot equipment
    item.containerId = 'equipped';
    item.slotIndex = -1;
    this.state.player.equipment[slotId] = item.instanceId;

    // Jika slot sudah terisi, tukar item lama ke slot Tas yang baru saja kosong
    if (prevEquipped) {
      prevEquipped.containerId = 'player_bag';
      prevEquipped.slotIndex = freedSlotIndex >= 0 ? freedSlotIndex : this.inventory.findFreeSlotIndex();
    }

    this.recalculateDerivedStats();
    this.state.dirtyStores.player = true;
    this.state.dirtyStores.inventory = true;
    this.state.uiFlags.inventoryDirty = true;
    this.state.uiFlags.hudDirty = true;

    this.eventBus.emit('INVENTORY_CHANGED', {
      usedSlots: this.inventory.getUsedSlotCount(),
      capacity: this.state.inventory.capacity,
    });
    this.eventBus.emit('EQUIPMENT_CHANGED', {
      slotId,
      equippedId: item.instanceId,
      derivedStats: this.state.player.derivedStats,
    });

    return { ok: true, slotId, equipped: item, swappedOut: prevEquipped };
  }

  unequipSlot(slotId) {
    const equipped = this.getEquippedItem(slotId);
    if (!equipped) return { ok: false, reason: 'SLOT_EMPTY' };

    const extraRemoved = slotId === 'backpack' ? equipped.derivedStats?.extraSlots || 0 : 0;
    const projectedCapacity = this.state.inventory.capacity - extraRemoved;
    const currentUsed = this.inventory.getUsedSlotCount();

    if (currentUsed >= projectedCapacity) {
      return { ok: false, reason: 'BAG_FULL' };
    }

    const freeSlot = this.inventory.findFreeSlotIndex();
    if (freeSlot === -1 || freeSlot >= projectedCapacity) {
      return { ok: false, reason: 'BAG_FULL' };
    }

    equipped.containerId = 'player_bag';
    equipped.slotIndex = freeSlot;
    this.state.player.equipment[slotId] = null;

    this.recalculateDerivedStats();
    this.state.dirtyStores.player = true;
    this.state.dirtyStores.inventory = true;
    this.state.uiFlags.inventoryDirty = true;
    this.state.uiFlags.hudDirty = true;

    this.eventBus.emit('INVENTORY_CHANGED', {
      usedSlots: this.inventory.getUsedSlotCount(),
      capacity: this.state.inventory.capacity,
    });
    this.eventBus.emit('EQUIPMENT_CHANGED', {
      slotId,
      equippedId: null,
      derivedStats: this.state.player.derivedStats,
    });

    return { ok: true, slotId, unequipped: equipped };
  }

  recalculateDerivedStats() {
    const weapon = this.getEquippedItem('weapon');
    const head = this.getEquippedItem('head');
    const chest = this.getEquippedItem('chest');
    const feet = this.getEquippedItem('feet');
    const backpack = this.getEquippedItem('backpack');

    const attackDamage = weapon ? weapon.derivedStats?.damage || 10 : 5;
    const attackSpeed = weapon ? weapon.derivedStats?.attackSpeed || 1.0 : 1.0;
    const critChancePct = weapon ? weapon.derivedStats?.critChancePct || 3 : 2;

    const armors = [head, chest, feet, backpack];
    let defense = 0;
    let bonusMaxHp = 0;
    let moveSpeedBonusPct = 0;
    let extraSlots = 0;

    for (let i = 0; i < armors.length; i += 1) {
      const piece = armors[i];
      if (!piece || !piece.derivedStats) continue;
      defense += piece.derivedStats.defense || 0;
      bonusMaxHp += piece.derivedStats.bonusMaxHp || 0;
      moveSpeedBonusPct += piece.derivedStats.moveSpeedBonusPct || 0;
      extraSlots += piece.derivedStats.extraSlots || 0;
    }

    const levelBonusHp = Math.max(0, (this.state.player.level || 1) - 1) * 10;
    const levelBonusStamina = Math.max(0, (this.state.player.level || 1) - 1) * 5;
    const nextMaxHp = GAME_CONFIG.PLAYER_MAX_HP + levelBonusHp + bonusMaxHp;
    this.state.player.maxHp = nextMaxHp;
    if (this.state.player.hp > nextMaxHp) {
      this.state.player.hp = nextMaxHp;
    }

    const nextMaxStamina = GAME_CONFIG.PLAYER_MAX_STAMINA + levelBonusStamina;
    this.state.player.maxStamina = nextMaxStamina;
    if (this.state.player.stamina > nextMaxStamina) {
      this.state.player.stamina = nextMaxStamina;
    }

    this.state.inventory.capacity = BASE_BAG_CAPACITY + extraSlots;

    const weaponSubtype = weapon?.weaponSubtype || weapon?.derivedStats?.weaponSubtype || null;
    const rangePx = weapon?.rangePx || weapon?.derivedStats?.rangePx || null;

    const derivedStats = {
      attackDamage,
      attackSpeed: round2(attackSpeed),
      critChancePct: round2(critChancePct),
      weaponSubtype,
      rangePx,
      defense,
      bonusMaxHp,
      moveSpeedBonusPct: round2(moveSpeedBonusPct),
      moveSpeedMultiplier: round2(1 + moveSpeedBonusPct / 100),
      extraSlots,
    };

    this.state.player.derivedStats = derivedStats;
    this.state.uiFlags.hudDirty = true;
    return derivedStats;
  }
}
