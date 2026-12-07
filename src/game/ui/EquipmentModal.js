import { UI_TEXT_ID } from '../data/i18n_id.js';
import { QUALITY_TIERS } from '../data/materials.js';
import { getTraitById } from '../data/traits.js';
import { EQUIPMENT_SLOTS } from '../systems/EquipmentSystem.js';
import { getItemIconSvg } from './ItemIcons.js';
import { bindSafeBackdropClose } from './modalUtils.js';

export class EquipmentModal {
  constructor(backdropEl, dispatcher, equipmentSystem, inventorySystem, getState) {
    this.backdropEl = backdropEl;
    this.dispatcher = dispatcher;
    this.equipmentSystem = equipmentSystem;
    this.inventorySystem = inventorySystem;
    this.getState = getState;
    this.selectedSlotId = 'weapon';
    this._openedAtMs = 0;

    this._renderScaffold();
    this._cacheElements();
    this._bindEvents();
  }

  _renderScaffold() {
    this.backdropEl.innerHTML = `
      <div class="modal-card inv-modal-card" role="dialog" aria-modal="true" aria-labelledby="equip-modal-title">
        <div class="modal-header">
          <h2 class="modal-title" id="equip-modal-title">${UI_TEXT_ID.EQUIP_TITLE}</h2>
          <button type="button" class="modal-close-btn" id="btn-equip-close">${UI_TEXT_ID.BTN_CLOSE}</button>
        </div>

        <div class="equip-body">
          <div class="equip-left-scroll">
            <h4 class="inv-section-heading">${UI_TEXT_ID.EQUIP_SLOTS_TITLE}</h4>
            <div class="equip-slots-list" id="equip-slots-list"></div>

            <h4 class="inv-section-heading" style="margin-top:12px;">${UI_TEXT_ID.EQUIP_BAG_TITLE}</h4>
            <div class="equip-bag-list" id="equip-bag-list"></div>
          </div>

          <div class="inv-detail-panel" id="equip-stats-panel"></div>
        </div>
      </div>
    `;
  }

  _cacheElements() {
    this.btnClose = this.backdropEl.querySelector('#btn-equip-close');
    this.elSlotsList = this.backdropEl.querySelector('#equip-slots-list');
    this.elBagList = this.backdropEl.querySelector('#equip-bag-list');
    this.elStatsPanel = this.backdropEl.querySelector('#equip-stats-panel');
  }

  _bindEvents() {
    this.btnClose.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    });
    bindSafeBackdropClose(
      this.backdropEl,
      () => this._openedAtMs,
      () => this.close()
    );
  }

  isOpen() {
    return this.backdropEl.classList.contains('open');
  }

  open() {
    this._openedAtMs = Date.now();
    this.backdropEl.classList.add('open');
    this.backdropEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close() {
    this.backdropEl.classList.remove('open');
    this.backdropEl.setAttribute('aria-hidden', 'true');
  }

  toggle() {
    if (this.isOpen()) this.close();
    else this.open();
  }

  render() {
    const state = this.getState();

    this.elSlotsList.innerHTML = '';
    for (let i = 0; i < EQUIPMENT_SLOTS.length; i += 1) {
      const slot = EQUIPMENT_SLOTS[i];
      const equipped = this.equipmentSystem.getEquippedItem(slot.id);
      const row = document.createElement('div');
      row.className = `equip-slot-row${this.selectedSlotId === slot.id ? ' selected' : ''}`;

      const itemInfoHtml = equipped
        ? `<div class="equip-item-name tier-${equipped.qualityTier}">${equipped.nameId}</div>
           <div class="inv-detail-meta">${UI_TEXT_ID.INV_DURABILITY}: ${equipped.durability}/${equipped.maxDurability}</div>`
        : `<div class="inv-detail-meta">${UI_TEXT_ID.EQUIP_SLOT_EMPTY}</div>`;

      row.innerHTML = `
        <div class="equip-slot-icon">${equipped ? getItemIconSvg(equipped.iconKey) : '—'}</div>
        <div class="equip-slot-meta">
          <div class="equip-slot-label">${slot.labelId}</div>
          ${itemInfoHtml}
        </div>
        ${
          equipped
            ? `<button type="button" class="modal-close-btn btn-unequip" data-slot="${slot.id}">${UI_TEXT_ID.EQUIP_BTN_UNEQUIP}</button>`
            : ''
        }
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.btn-unequip')) return;
        this.selectedSlotId = slot.id;
        this.render();
      });

      const btnUnequip = row.querySelector('.btn-unequip');
      if (btnUnequip) {
        btnUnequip.addEventListener('click', () => {
          this.dispatcher.dispatch('UNEQUIP_ITEM', { slotId: slot.id });
          this.render();
        });
      }

      this.elSlotsList.appendChild(row);
    }

    // Peralatan yang berada di Tas
    const bagGear = this.inventorySystem
      .getBagItems()
      .filter((it) => it.itemType === 'equipment');

    if (bagGear.length === 0) {
      this.elBagList.innerHTML = `<div class="inv-detail-meta">${UI_TEXT_ID.EQUIP_NO_BAG_GEAR}</div>`;
    } else {
      this.elBagList.innerHTML = '';
      for (let i = 0; i < bagGear.length; i += 1) {
        const gear = bagGear[i];
        const tierInfo = QUALITY_TIERS[gear.qualityTier] || QUALITY_TIERS[1];
        const row = document.createElement('div');
        row.className = 'equip-slot-row';
        row.innerHTML = `
          <div class="equip-slot-icon">${getItemIconSvg(gear.iconKey)}</div>
          <div class="equip-slot-meta">
            <div class="equip-item-name tier-${gear.qualityTier}">${gear.nameId}</div>
            <div class="inv-detail-meta">${tierInfo.nameId} · ${gear.durability}/${gear.maxDurability}</div>
          </div>
          <button type="button" class="inv-btn primary btn-equip-bag" style="flex:0 0 auto; min-width:74px;">${UI_TEXT_ID.EQUIP_BTN_EQUIP}</button>
        `;
        row.querySelector('.btn-equip-bag').addEventListener('click', () => {
          this.dispatcher.dispatch('EQUIP_ITEM', { instanceId: gear.instanceId });
          this.selectedSlotId = gear.equipSlot || this.selectedSlotId;
          this.render();
        });
        this.elBagList.appendChild(row);
      }
    }

    this._renderStatsPanel(state);
  }

  _renderStatsPanel(state) {
    const ds = state.player.derivedStats || {};
    const selectedItem = this.equipmentSystem.getEquippedItem(this.selectedSlotId);
    const slotLabel =
      EQUIPMENT_SLOTS.find((s) => s.id === this.selectedSlotId)?.labelId || this.selectedSlotId;

    let selectedHtml = `<div class="inv-detail-meta">Slot ${slotLabel}: ${UI_TEXT_ID.EQUIP_SLOT_EMPTY}</div>`;
    if (selectedItem) {
      const attrs = selectedItem.attributes || {};
      const traitsHtml =
        selectedItem.traits && selectedItem.traits.length > 0
          ? selectedItem.traits
              .map((tid) => getTraitById(tid)?.nameId || tid)
              .join(', ')
          : UI_TEXT_ID.INV_NO_TRAIT;

      selectedHtml = `
        <div class="equip-selected-box">
          <div class="equip-item-name tier-${selectedItem.qualityTier}">${selectedItem.nameId}</div>
          <div class="inv-detail-meta" style="margin-bottom:6px;">Trait: ${traitsHtml}</div>
          <div class="attr-table">
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KEKERASAN}</span><span>${Number(attrs.kekerasan || 0).toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KETANGGUHAN}</span><span>${Number(attrs.ketangguhan || 0).toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KETAJAMAN}</span><span>${Number(attrs.ketajaman || 0).toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KELENTURAN}</span><span>${Number(attrs.kelenturan || 0).toFixed(2)}</span></div>
          </div>
        </div>
      `;
    }

    this.elStatsPanel.innerHTML = `
      <div>
        <h4 class="inv-section-heading">${UI_TEXT_ID.EQUIP_STATS_TITLE}</h4>
        <div class="attr-table">
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_DAMAGE}</span><span>${ds.attackDamage ?? 5}</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_ATTACK_SPEED}</span><span>${Number(ds.attackSpeed ?? 1).toFixed(2)}x</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_CRIT}</span><span>${Number(ds.critChancePct ?? 2).toFixed(1)}%</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_DEFENSE}</span><span>${ds.defense ?? 0}</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_MAX_HP}</span><span>${state.player.maxHp}</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_MOVE_SPEED}</span><span>+${Number(ds.moveSpeedBonusPct ?? 0).toFixed(1)}%</span></div>
          <div class="attr-row"><span>${UI_TEXT_ID.STAT_BAG_CAP}</span><span>${state.inventory.capacity} slot</span></div>
        </div>
      </div>

      <div style="margin-top:8px;">
        <h4 class="inv-section-heading">Detail Slot Dipilih (${slotLabel})</h4>
        ${selectedHtml}
      </div>
    `;
  }
}
