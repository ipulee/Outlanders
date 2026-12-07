import { getAllBuildings, getBuildingDef } from '../data/buildings.js';
import { UI_TEXT_ID } from '../data/i18n_id.js';
import { QUALITY_TIERS } from '../data/materials.js';
import { getItemIconSvg } from './ItemIcons.js';
import { bindSafeBackdropClose } from './modalUtils.js';

const REASON_LABELS = Object.freeze({
  OUTSIDE_BASE: UI_TEXT_ID.BUILD_OUTSIDE_BASE,
  NEED_FLOOR: UI_TEXT_ID.BUILD_NEED_FLOOR,
  OCCUPIED: UI_TEXT_ID.BUILD_OCCUPIED,
  NO_MATERIAL: UI_TEXT_ID.BUILD_NO_MATERIAL,
  PLAYER_BLOCKING: UI_TEXT_ID.BUILD_PLAYER_BLOCKING,
});

export class BaseModal {
  constructor({
    buildToolbarEl,
    chestBackdropEl,
    dispatcher,
    baseBuildingSystem,
    inventorySystem,
    getState,
  }) {
    this.buildToolbarEl = buildToolbarEl;
    this.chestBackdropEl = chestBackdropEl;
    this.dispatcher = dispatcher;
    this.baseBuilding = baseBuildingSystem;
    this.inventory = inventorySystem;
    this.getState = getState;

    this.activeChestId = null;
    this.selectedTransferItem = null; // { source: 'bag' | 'chest', instanceId }
    this._chestOpenedAtMs = 0;

    this._renderChestScaffold();
    this._cacheChestElements();
    this._bindChestEvents();
  }

  _renderChestScaffold() {
    this.chestBackdropEl.innerHTML = `
      <div class="modal-card inv-modal-card" role="dialog" aria-modal="true" aria-labelledby="chest-modal-title">
        <div class="modal-header">
          <h2 class="modal-title" id="chest-modal-title">${UI_TEXT_ID.CHEST_TITLE}</h2>
          <button type="button" class="modal-close-btn" id="btn-chest-close">${UI_TEXT_ID.BTN_CLOSE}</button>
        </div>

        <div class="chest-body">
          <div class="chest-pane">
            <div class="chest-pane-head" id="chest-bag-head">${UI_TEXT_ID.CHEST_BAG_TITLE}</div>
            <div class="chest-grid-scroll">
              <div class="chest-grid" id="chest-bag-grid"></div>
            </div>
          </div>

          <div class="chest-pane">
            <div class="chest-pane-head" id="chest-storage-head">${UI_TEXT_ID.CHEST_STORAGE_TITLE} (0/16)</div>
            <div class="chest-grid-scroll">
              <div class="chest-grid" id="chest-storage-grid"></div>
            </div>
          </div>
        </div>

        <div class="chest-footer" id="chest-footer"></div>
      </div>
    `;
  }

  _cacheChestElements() {
    this.btnChestClose = this.chestBackdropEl.querySelector('#btn-chest-close');
    this.elBagHead = this.chestBackdropEl.querySelector('#chest-bag-head');
    this.elStorageHead = this.chestBackdropEl.querySelector('#chest-storage-head');
    this.elBagGrid = this.chestBackdropEl.querySelector('#chest-bag-grid');
    this.elStorageGrid = this.chestBackdropEl.querySelector('#chest-storage-grid');
    this.elChestFooter = this.chestBackdropEl.querySelector('#chest-footer');
  }

  _bindChestEvents() {
    this.btnChestClose.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closeChest();
    });
    bindSafeBackdropClose(
      this.chestBackdropEl,
      () => this._chestOpenedAtMs,
      () => this.closeChest()
    );
  }

  isChestOpen() {
    return this.chestBackdropEl.classList.contains('open');
  }

  openChest(structureId) {
    this.activeChestId = structureId;
    this.selectedTransferItem = null;
    this._chestOpenedAtMs = Date.now();
    this.chestBackdropEl.classList.add('open');
    this.chestBackdropEl.setAttribute('aria-hidden', 'false');
    this.renderChest();
  }

  closeChest() {
    this.activeChestId = null;
    this.selectedTransferItem = null;
    this.chestBackdropEl.classList.remove('open');
    this.chestBackdropEl.setAttribute('aria-hidden', 'true');
  }

  renderChest() {
    if (!this.activeChestId) return;
    const state = this.getState();
    const str = state.base.structures.get(this.activeChestId);
    if (!str) {
      this.closeChest();
      return;
    }

    const def = getBuildingDef(str.buildingId);
    const maxSlots = def?.storageSlots || 16;
    const bagItems = this.inventory.getBagItems();
    const chestItems = this.baseBuilding.getChestItems(this.activeChestId);

    this.elBagHead.textContent = `${UI_TEXT_ID.CHEST_BAG_TITLE} (${bagItems.length}/${state.inventory.capacity})`;
    this.elStorageHead.textContent = `${UI_TEXT_ID.CHEST_STORAGE_TITLE} (${chestItems.length}/${maxSlots})`;

    this._renderItemGrid(this.elBagGrid, bagItems, 'bag', UI_TEXT_ID.INV_EMPTY);
    this._renderItemGrid(this.elStorageGrid, chestItems, 'chest', UI_TEXT_ID.CHEST_EMPTY);
    this._renderChestFooter(bagItems, chestItems);
  }

  _renderItemGrid(containerEl, items, source, emptyText) {
    containerEl.innerHTML = '';
    if (items.length === 0) {
      containerEl.innerHTML = `<div class="inv-empty-state">${emptyText}</div>`;
      return;
    }

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const isSelected =
        this.selectedTransferItem?.source === source &&
        this.selectedTransferItem?.instanceId === item.instanceId;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `inv-slot-card${isSelected ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="inv-slot-icon">${getItemIconSvg(item.iconKey)}</div>
        <div class="inv-slot-name tier-${item.qualityTier || 1}">${item.nameId}</div>
        <div class="inv-slot-meta">x${item.quantity}</div>
      `;
      card.addEventListener('click', () => {
        this.selectedTransferItem = { source, instanceId: item.instanceId };
        this.renderChest();
      });
      containerEl.appendChild(card);
    }
  }

  _renderChestFooter(bagItems, chestItems) {
    if (!this.selectedTransferItem) {
      this.elChestFooter.innerHTML = `<span class="chest-hint">${UI_TEXT_ID.INV_SELECT_HINT}</span>`;
      return;
    }

    const list = this.selectedTransferItem.source === 'bag' ? bagItems : chestItems;
    const item = list.find((it) => it.instanceId === this.selectedTransferItem.instanceId);
    if (!item) {
      this.selectedTransferItem = null;
      this.elChestFooter.innerHTML = `<span class="chest-hint">${UI_TEXT_ID.INV_SELECT_HINT}</span>`;
      return;
    }

    const tierInfo = QUALITY_TIERS[item.qualityTier] || QUALITY_TIERS[1];
    const isFromBag = this.selectedTransferItem.source === 'bag';
    const oneLabel = isFromBag ? UI_TEXT_ID.CHEST_DEPOSIT_ONE : UI_TEXT_ID.CHEST_WITHDRAW_ONE;
    const allLabel = isFromBag ? UI_TEXT_ID.CHEST_DEPOSIT_ALL : UI_TEXT_ID.CHEST_WITHDRAW_ALL;

    this.elChestFooter.innerHTML = `
      <div class="chest-selected-info">
        <strong class="tier-${item.qualityTier || 1}">${item.nameId}</strong>
        <span>(${tierInfo.nameId} · x${item.quantity})</span>
      </div>
      <div class="chest-footer-actions">
        <button type="button" class="inv-btn primary" id="btn-chest-one">${oneLabel}</button>
        ${item.quantity > 1 ? `<button type="button" class="inv-btn" id="btn-chest-all">${allLabel}</button>` : ''}
      </div>
    `;

    const cmd = isFromBag ? 'DEPOSIT_TO_CHEST' : 'WITHDRAW_FROM_CHEST';
    this.elChestFooter.querySelector('#btn-chest-one').addEventListener('click', () => {
      this.dispatcher.dispatch(cmd, {
        structureId: this.activeChestId,
        instanceId: item.instanceId,
        qty: 1,
      });
    });

    const btnAll = this.elChestFooter.querySelector('#btn-chest-all');
    if (btnAll) {
      btnAll.addEventListener('click', () => {
        this.dispatcher.dispatch(cmd, {
          structureId: this.activeChestId,
          instanceId: item.instanceId,
          qty: item.quantity,
        });
      });
    }
  }

  renderBuildToolbar() {
    const state = this.getState();
    const bm = state.base.buildMode;
    if (!bm.active) {
      this.buildToolbarEl.classList.remove('open');
      this.buildToolbarEl.setAttribute('aria-hidden', 'true');
      return;
    }

    this.buildToolbarEl.classList.add('open');
    this.buildToolbarEl.setAttribute('aria-hidden', 'false');

    const buildings = getAllBuildings();
    const selectedDef = getBuildingDef(bm.selectedBuildingId) || buildings[0];
    const costs = this.baseBuilding.getCostAvailability(selectedDef.id);
    const statusText = bm.isValid
      ? UI_TEXT_ID.BUILD_VALID
      : REASON_LABELS[bm.invalidReason] || UI_TEXT_ID.BUILD_OCCUPIED;

    this.buildToolbarEl.innerHTML = `
      <div class="build-toolbar-head">
        <span class="build-toolbar-title">${UI_TEXT_ID.BUILD_TITLE}</span>
        <span class="build-status-pill ${bm.isValid ? 'valid' : 'invalid'}">${statusText}</span>
        <button type="button" class="modal-close-btn" id="btn-build-exit">${UI_TEXT_ID.BUILD_EXIT_BTN}</button>
      </div>

      <div class="build-palette">
        ${buildings
          .map((b) => {
            const active = b.id === selectedDef.id;
            const affordable = this.baseBuilding.hasMaterialsForBuilding(b.id);
            return `
              <button type="button" class="build-item-btn${active ? ' selected' : ''}${affordable ? '' : ' unaffordable'}" data-building-id="${b.id}">
                <span class="build-item-icon">${getItemIconSvg(b.iconKey)}</span>
                <span class="build-item-name">${b.nameId}</span>
              </button>
            `;
          })
          .join('')}
      </div>

      <div class="build-toolbar-foot">
        <div class="build-cost-list">
          ${costs
            .map(
              (c) =>
                `<span class="build-cost-chip ${c.satisfied ? 'ok' : 'low'}">${c.labelId}: ${c.have}/${c.required}</span>`
            )
            .join('')}
        </div>
        <div class="build-actions">
          <button type="button" class="inv-btn danger" id="btn-build-demolish">${UI_TEXT_ID.BUILD_DEMOLISH_BTN}</button>
          <button type="button" class="inv-btn primary" id="btn-build-place" ${bm.isValid ? '' : 'disabled'}>${UI_TEXT_ID.BUILD_PLACE_BTN}</button>
        </div>
      </div>
    `;

    this.buildToolbarEl.querySelector('#btn-build-exit').addEventListener('click', () => {
      this.dispatcher.dispatch('TOGGLE_BUILD_MODE', { active: false });
    });

    this.buildToolbarEl.querySelector('#btn-build-place').addEventListener('click', () => {
      this.dispatcher.dispatch('PLACE_STRUCTURE');
    });

    this.buildToolbarEl.querySelector('#btn-build-demolish').addEventListener('click', () => {
      this.dispatcher.dispatch('DEMOLISH_STRUCTURE');
    });

    const itemBtns = this.buildToolbarEl.querySelectorAll('.build-item-btn');
    for (const btn of itemBtns) {
      btn.addEventListener('click', () => {
        this.dispatcher.dispatch('SELECT_BUILDING', { buildingId: btn.dataset.buildingId });
      });
    }
  }
}
