import { UI_TEXT_ID } from '../data/i18n_id.js';
import { BaseModal } from './BaseModal.js';
import { CraftingModal } from './CraftingModal.js';
import { EquipmentModal } from './EquipmentModal.js';
import { HudView } from './HudView.js';
import { InventoryModal } from './InventoryModal.js';
import { TouchControls } from './TouchControls.js';

const BUILD_REJECT_TOASTS = Object.freeze({
  OUTSIDE_BASE: UI_TEXT_ID.BUILD_OUTSIDE_BASE,
  NEED_FLOOR: UI_TEXT_ID.BUILD_NEED_FLOOR,
  OCCUPIED: UI_TEXT_ID.BUILD_OCCUPIED,
  NO_MATERIAL: UI_TEXT_ID.BUILD_NO_MATERIAL,
  PLAYER_BLOCKING: UI_TEXT_ID.BUILD_PLAYER_BLOCKING,
  BLOCKED_BY_PLAYER: UI_TEXT_ID.BUILD_PLAYER_BLOCKING,
  CHEST_NOT_EMPTY: UI_TEXT_ID.TOAST_CHEST_NOT_EMPTY,
  DEMOLISH_HAS_OBJECT: UI_TEXT_ID.TOAST_DEMOLISH_HAS_OBJECT,
});

export class UIManager {
  constructor({
    overlayRoot,
    dispatcher,
    eventBus,
    inventorySystem,
    craftingSystem,
    equipmentSystem,
    baseBuildingSystem,
    getState,
  }) {
    this.inventorySystem = inventorySystem;
    this.craftingSystem = craftingSystem;
    this.equipmentSystem = equipmentSystem;
    this.baseBuildingSystem = baseBuildingSystem;
    this.dispatcher = dispatcher;
    this.getState = getState;

    this.hud = new HudView(overlayRoot, dispatcher);
    this.inventoryModal = new InventoryModal(
      this.hud.inventoryModalBackdrop,
      dispatcher,
      inventorySystem,
      getState
    );
    this.craftingModal = new CraftingModal(
      this.hud.craftingModalBackdrop,
      dispatcher,
      craftingSystem,
      getState
    );
    this.equipmentModal = new EquipmentModal(
      this.hud.equipmentModalBackdrop,
      dispatcher,
      equipmentSystem,
      inventorySystem,
      getState
    );
    this.baseModal = new BaseModal({
      buildToolbarEl: this.hud.buildToolbarEl,
      chestBackdropEl: this.hud.chestModalBackdrop,
      dispatcher,
      baseBuildingSystem,
      inventorySystem,
      getState,
    });

    this.hud.btnOpenInventory.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._toggleModal('inventory');
    });
    this.hud.btnOpenCrafting.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._toggleModal('crafting');
    });
    this.hud.btnOpenEquipment.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._toggleModal('equipment');
    });
    this.hud.btnOpenBuild.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._toggleBuildMode();
    });

    this.controls = new TouchControls({
      joystickZone: this.hud.joystickZone,
      joystickBase: this.hud.joystickBase,
      joystickKnob: this.hud.joystickKnob,
      btnDodge: this.hud.btnDodge,
      btnAction: this.hud.btnAction,
      secondaryActionsEl: this.hud.elSecondaryActions,
      floatingMenuEl: this.hud.elFloatingNodeMenu,
      btnQuick1: this.hud.btnQuick1,
      btnQuick2: this.hud.btnQuick2,
      dispatcher,
      getState,
      onToggleInventory: () => this._toggleModal('inventory'),
      onToggleCrafting: () => this._toggleModal('crafting'),
      onToggleEquipment: () => this._toggleModal('equipment'),
      onToggleBuildMode: (forcedActive) => this._toggleBuildMode(forcedActive),
    });

    this._lastWellFedSec = -1;
    const state = getState();
    this.hud.syncSettingsButtons(state.settings.targetFps, state.settings.joystickMode);

    this._unsubs = [
      eventBus.on('GATHER_REJECTED', ({ reason }) => {
        if (reason === 'TOOL_TIER_LOW') {
          this.hud.showToast(UI_TEXT_ID.TOAST_TOOL_TIER_LOW);
        } else if (reason === 'NO_TOOL') {
          this.hud.showToast(UI_TEXT_ID.TOAST_NO_TOOL);
        } else if (reason === 'ACTION_EXHAUSTED') {
          this.hud.showToast(UI_TEXT_ID.TOAST_ACTION_EXHAUSTED);
        }
      }),
      eventBus.on('ATTACK_REJECTED', ({ reason }) => {
        if (reason === 'NO_AMMO') {
          this.hud.showToast(UI_TEXT_ID.TOAST_NO_ARROWS);
        }
      }),
      eventBus.on('NODE_DEPLETED', ({ overflowQty }) => {
        if (overflowQty > 0) {
          this.hud.showToast(UI_TEXT_ID.TOAST_BAG_FULL);
        }
      }),
      eventBus.on('NODE_SECONDARY_GATHERED', ({ overflowQty }) => {
        if (overflowQty > 0) {
          this.hud.showToast(UI_TEXT_ID.TOAST_BAG_FULL);
        }
      }),
      eventBus.on('ITEM_USED', () => {
        this.hud.showToast(UI_TEXT_ID.TOAST_HEALED);
      }),
      eventBus.on('CRAFT_COMPLETED', ({ outputNameId, quantity }) => {
        const qtySuffix = quantity > 1 ? ` x${quantity}` : '';
        this.hud.showToast(`${UI_TEXT_ID.TOAST_CRAFT_SUCCESS} ${outputNameId}${qtySuffix}`);
        if (this.craftingModal.isOpen()) this.craftingModal.render();
      }),
      eventBus.on('CRAFT_REJECTED', ({ reason }) => {
        if (reason === 'STATION_REQUIRED') {
          this.hud.showToast(UI_TEXT_ID.TOAST_CRAFT_STATION_REQ);
        } else if (reason === 'BAG_FULL') {
          this.hud.showToast(UI_TEXT_ID.TOAST_BAG_FULL);
        } else if (reason === 'MISSING_MATERIALS') {
          this.hud.showToast(UI_TEXT_ID.CRAFT_MISSING_MATERIAL);
        }
      }),
      eventBus.on('EQUIPMENT_CHANGED', ({ equippedId }) => {
        this.hud.showToast(
          equippedId ? UI_TEXT_ID.TOAST_EQUIP_SUCCESS : UI_TEXT_ID.TOAST_UNEQUIP_SUCCESS
        );
        if (this.equipmentModal.isOpen()) this.equipmentModal.render();
      }),
      eventBus.on('ZONE_CHANGED', () => {
        if (this.craftingModal.isOpen()) this.craftingModal.render();
      }),
      eventBus.on('PLAYER_LEVEL_UP', ({ level }) => {
        this.hud.showToast(`${UI_TEXT_ID.TOAST_LEVEL_UP} Lv.${level}`);
      }),
      eventBus.on('PLAYER_RESPAWNED', () => {
        this.hud.showToast(UI_TEXT_ID.TOAST_RESPAWN_BASE);
      }),
      eventBus.on('QUICK_SLOT_EMPTY', () => {
        this.hud.showToast(UI_TEXT_ID.TOAST_NO_QUICK_ITEM);
      }),
      eventBus.on('OPEN_CHEST', ({ structureId }) => {
        this._closeAllModals();
        this.baseModal.openChest(structureId);
      }),
      eventBus.on('OPEN_CRAFTING_STATION', ({ station }) => {
        this._closeAllModals();
        this.craftingModal.openStation(station);
      }),
      eventBus.on('CHEST_CHANGED', () => {
        if (this.baseModal.isChestOpen()) {
          this.baseModal.renderChest();
        }
      }),
      eventBus.on('CHEST_FULL', () => {
        this.hud.showToast(UI_TEXT_ID.TOAST_CHEST_FULL);
      }),
      eventBus.on('STRUCTURE_PLACED', ({ def }) => {
        this.hud.showToast(`${UI_TEXT_ID.TOAST_BUILT_SUCCESS} ${def?.nameId || ''}`.trim());
      }),
      eventBus.on('STRUCTURE_REMOVED', () => {
        this.hud.showToast(UI_TEXT_ID.TOAST_DEMOLISHED);
      }),
      eventBus.on('BUILD_REJECTED', ({ reason }) => {
        const msg = BUILD_REJECT_TOASTS[reason];
        if (msg) {
          this.hud.showToast(msg);
        } else if (reason === 'BAG_FULL') {
          this.hud.showToast(UI_TEXT_ID.TOAST_BAG_FULL);
        }
      }),
    ];
  }

  isAnyModalOpen() {
    return (
      Boolean(this.hud.settingsModal?.classList?.contains('open')) ||
      this.inventoryModal.isOpen() ||
      this.craftingModal.isOpen() ||
      this.equipmentModal.isOpen() ||
      this.baseModal.isChestOpen()
    );
  }

  _clearFloatingMenu() {
    const state = this.getState();
    if (state?.uiFlags?.floatingNodeMenu) {
      state.uiFlags.floatingNodeMenu = null;
      state.uiFlags.hudDirty = true;
    }
  }

  _closeAllModals() {
    this._clearFloatingMenu();
    this.hud.closeSettings();
    this.inventoryModal.close();
    this.craftingModal.close();
    this.equipmentModal.close();
    this.baseModal.closeChest();
  }

  _toggleBuildMode(forcedActive) {
    const currentlyActive = Boolean(this.getState().base?.buildMode?.active);
    const nextActive = typeof forcedActive === 'boolean' ? forcedActive : !currentlyActive;
    if (nextActive) {
      this._closeAllModals();
    } else {
      this._clearFloatingMenu();
    }
    this.dispatcher.dispatch('TOGGLE_BUILD_MODE', { active: nextActive });
  }

  _toggleModal(which) {
    this._clearFloatingMenu();
    this.hud.closeSettings();
    this.baseModal.closeChest();
    if (which === 'inventory') {
      this.craftingModal.close();
      this.equipmentModal.close();
      this.inventoryModal.toggle();
    } else if (which === 'crafting') {
      this.inventoryModal.close();
      this.equipmentModal.close();
      this.craftingModal.toggle();
    } else if (which === 'equipment') {
      this.inventoryModal.close();
      this.craftingModal.close();
      this.equipmentModal.toggle();
    }
  }

  flushDirty(gameState) {
    const now = Date.now();
    const wellFedRemSec =
      gameState.player.wellFedUntilMs > now
        ? Math.ceil((gameState.player.wellFedUntilMs - now) / 1000)
        : 0;
    const wellFedChanged = wellFedRemSec !== this._lastWellFedSec;

    if (gameState.uiFlags.hudDirty || wellFedChanged) {
      gameState.uiFlags.hudDirty = false;
      this._lastWellFedSec = wellFedRemSec;
      this.hud.updateHud(gameState, this.inventorySystem.getUsedSlotCount());
    }
    if (gameState.uiFlags.minimapDirty) {
      gameState.uiFlags.minimapDirty = false;
      this.hud.updateMinimap(gameState);
    }
    if (gameState.uiFlags.buildDirty) {
      gameState.uiFlags.buildDirty = false;
      this.baseModal.renderBuildToolbar();
    }
    if (gameState.uiFlags.inventoryDirty) {
      gameState.uiFlags.inventoryDirty = false;
      if (this.inventoryModal.isOpen()) {
        this.inventoryModal.render();
      }
      if (this.craftingModal.isOpen()) {
        this.craftingModal.render();
      }
      if (this.equipmentModal.isOpen()) {
        this.equipmentModal.render();
      }
      if (this.baseModal.isChestOpen()) {
        this.baseModal.renderChest();
      }
      if (gameState.base?.buildMode?.active) {
        this.baseModal.renderBuildToolbar();
      }
    }
  }

  destroy() {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]();
    }
  }
}
