import { getActiveAttributeKeys } from '../core/AttributeUtils.js';
import { UI_TEXT_ID } from '../data/i18n_id.js';
import { QUALITY_TIERS, getMaterialDomain } from '../data/materials.js';
import { getTraitById } from '../data/traits.js';
import { getItemIconSvg } from './ItemIcons.js';
import { bindSafeBackdropClose } from './modalUtils.js';

const SORT_CYCLE = ['category', 'name', 'quality'];
const ATTRIBUTE_LABEL_MAP = {
  kekerasan: UI_TEXT_ID.ATTR_KEKERASAN,
  ketangguhan: UI_TEXT_ID.ATTR_KETANGGUHAN,
  ketajaman: UI_TEXT_ID.ATTR_KETAJAMAN,
  kelenturan: UI_TEXT_ID.ATTR_KELENTURAN,
  kemurnian: UI_TEXT_ID.ATTR_KEMURNIAN,
};

export class InventoryModal {
  constructor(backdropEl, dispatcher, inventorySystem, getState) {
    this.backdropEl = backdropEl;
    this.dispatcher = dispatcher;
    this.inventorySystem = inventorySystem;
    this.getState = getState;
    this.selectedInstanceId = null;
    this._openedAtMs = 0;

    this._renderScaffold();
    this._cacheElements();
    this._bindEvents();
  }

  _renderScaffold() {
    this.backdropEl.innerHTML = `
      <div class="modal-card inv-modal-card" role="dialog" aria-modal="true" aria-labelledby="inv-modal-title">
        <div class="modal-header">
          <h2 class="modal-title" id="inv-modal-title">${UI_TEXT_ID.INV_TITLE} (0/20)</h2>
          <div class="modal-header-actions">
            <button type="button" class="modal-close-btn" id="btn-inv-sort">${UI_TEXT_ID.INV_SORT_CATEGORY}</button>
            <button type="button" class="modal-close-btn" id="btn-inv-close">${UI_TEXT_ID.BTN_CLOSE}</button>
          </div>
        </div>

        <div class="inv-filter-bar" role="tablist">
          <button type="button" class="inv-tab-btn active" data-filter="all">${UI_TEXT_ID.INV_TAB_ALL}</button>
          <button type="button" class="inv-tab-btn" data-filter="material">${UI_TEXT_ID.INV_TAB_MATERIALS}</button>
          <button type="button" class="inv-tab-btn" data-filter="gear">${UI_TEXT_ID.INV_TAB_GEAR}</button>
          <button type="button" class="inv-tab-btn" data-filter="consumable">${UI_TEXT_ID.INV_TAB_CONSUMABLES}</button>
        </div>

        <div class="inv-body">
          <div class="inv-grid-scroll">
            <div class="inv-grid" id="inv-grid"></div>
          </div>
          <div class="inv-detail-panel" id="inv-detail-panel"></div>
        </div>
      </div>
    `;
  }

  _cacheElements() {
    this.elTitle = this.backdropEl.querySelector('#inv-modal-title');
    this.btnSort = this.backdropEl.querySelector('#btn-inv-sort');
    this.btnClose = this.backdropEl.querySelector('#btn-inv-close');
    this.tabButtons = Array.from(this.backdropEl.querySelectorAll('.inv-tab-btn'));
    this.elGrid = this.backdropEl.querySelector('#inv-grid');
    this.elDetail = this.backdropEl.querySelector('#inv-detail-panel');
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

    this.btnSort.addEventListener('click', () => {
      const state = this.getState();
      const idx = SORT_CYCLE.indexOf(state.inventory.sortMode);
      state.inventory.sortMode = SORT_CYCLE[(idx + 1) % SORT_CYCLE.length];
      this.render();
    });

    for (const btn of this.tabButtons) {
      btn.addEventListener('click', () => {
        const state = this.getState();
        state.inventory.filterTab = btn.dataset.filter;
        for (const t of this.tabButtons) {
          t.classList.toggle('active', t === btn);
        }
        this.render();
      });
    }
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
    const used = this.inventorySystem.getUsedSlotCount();
    this.elTitle.textContent = `${UI_TEXT_ID.INV_TITLE} (${used}/${state.inventory.capacity})`;

    const sortLabels = {
      category: UI_TEXT_ID.INV_SORT_CATEGORY,
      name: UI_TEXT_ID.INV_SORT_NAME,
      quality: UI_TEXT_ID.INV_SORT_QUALITY,
    };
    this.btnSort.textContent = sortLabels[state.inventory.sortMode] || UI_TEXT_ID.INV_SORT_CATEGORY;

    const items = this.inventorySystem.getFilteredAndSorted();

    if (items.length === 0) {
      this.elGrid.innerHTML = `<div class="inv-empty-state" style="grid-column: 1 / -1;">${UI_TEXT_ID.INV_EMPTY}</div>`;
      this.selectedInstanceId = null;
      this._renderDetail(null);
      return;
    }

    if (!this.selectedInstanceId || !items.some((it) => it.instanceId === this.selectedInstanceId)) {
      this.selectedInstanceId = items[0].instanceId;
    }

    this.elGrid.innerHTML = '';
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `inv-slot-card${it.instanceId === this.selectedInstanceId ? ' selected' : ''}`;
      const tierInfo = QUALITY_TIERS[it.qualityTier] || QUALITY_TIERS[1];
      const metaText =
        it.itemType === 'equipment' && typeof it.durability === 'number'
          ? `${it.durability}/${it.maxDurability}`
          : `x${it.quantity} · ${tierInfo.nameId}`;

      card.innerHTML = `
        <div class="inv-slot-icon">${getItemIconSvg(it.iconKey)}</div>
        <div class="inv-slot-name tier-${it.qualityTier}">${it.nameId}</div>
        <div class="inv-slot-meta">${metaText}</div>
      `;
      card.addEventListener('click', () => {
        this.selectedInstanceId = it.instanceId;
        this.render();
      });
      this.elGrid.appendChild(card);
    }

    const selectedItem = items.find((it) => it.instanceId === this.selectedInstanceId) || null;
    this._renderDetail(selectedItem);
  }

  _renderDetail(item) {
    if (!item) {
      this.elDetail.innerHTML = `<div class="inv-empty-state">${UI_TEXT_ID.INV_SELECT_HINT}</div>`;
      return;
    }

    const tierInfo = QUALITY_TIERS[item.qualityTier] || QUALITY_TIERS[1];
    const typeLabel =
      item.itemType === 'equipment'
        ? UI_TEXT_ID.INV_TAB_GEAR
        : item.itemType === 'consumable'
        ? UI_TEXT_ID.INV_TAB_CONSUMABLES
        : UI_TEXT_ID.INV_TAB_MATERIALS;

    const attrs = item.attributes || {};
    const durHtml =
      item.itemType === 'equipment' && typeof item.durability === 'number'
        ? `<div class="inv-detail-meta">${UI_TEXT_ID.INV_DURABILITY}: ${item.durability}/${item.maxDurability}</div>`
        : '';

    let traitsHtml = `<div class="inv-detail-meta">${UI_TEXT_ID.INV_NO_TRAIT}</div>`;
    if (item.traits && item.traits.length > 0) {
      traitsHtml = item.traits
        .map((tid) => {
          const def = getTraitById(tid);
          if (!def) return '';
          const evoBadge = def.isEvolved ? ' <span class="trait-evolved-tag">Evolusi</span>' : '';
          return `<div><span class="trait-item-name${def.isEvolved ? ' evolved' : ''}">${def.nameId}</span>${evoBadge} — <span class="inv-detail-meta">${def.descriptionId}</span></div>`;
        })
        .join('');
    }

    let gearStatsHtml = '';
    if (item.itemType === 'equipment' && item.derivedStats) {
      const ds = item.derivedStats;
      const parts = [];
      if (typeof ds.damage === 'number' && ds.damage > 0) parts.push(`${UI_TEXT_ID.STAT_DAMAGE}: ${ds.damage}`);
      if (typeof ds.toolPower === 'number' && ds.toolPower > 0) parts.push(`${UI_TEXT_ID.STAT_TOOL_POWER}: ${ds.toolPower}`);
      if (typeof ds.rangePx === 'number' && ds.rangePx > 0) parts.push(`Jangkauan: ${ds.rangePx} px`);
      if (typeof ds.defense === 'number') parts.push(`${UI_TEXT_ID.STAT_DEFENSE}: +${ds.defense}`);
      if (typeof ds.bonusMaxHp === 'number' && ds.bonusMaxHp > 0) parts.push(`${UI_TEXT_ID.STAT_MAX_HP}: +${ds.bonusMaxHp}`);
      if (typeof ds.extraSlots === 'number' && ds.extraSlots > 0) parts.push(`${UI_TEXT_ID.STAT_BAG_CAP}: +${ds.extraSlots}`);
      if (parts.length > 0) {
        gearStatsHtml = `<div class="inv-detail-meta">${parts.join(' · ')}</div>`;
      }
    }

    const domain = item.attributeDomain ? getMaterialDomain(item.attributeDomain) : null;
    const domainBadgeHtml = domain
      ? `<span class="domain-badge domain-${domain.id}">${domain.labelId}</span>`
      : '';

    const activeAttrKeys = getActiveAttributeKeys(item);
    const attrRowsHtml = activeAttrKeys
      .map((key) => {
        const label = ATTRIBUTE_LABEL_MAP[key] || key;
        return `<div class="attr-row"><span>${label}</span><span>${Number(attrs[key] || 0).toFixed(2)}</span></div>`;
      })
      .join('');

    this.elDetail.innerHTML = `
      <div>
        <div class="inv-detail-title-row">
          <h3 class="inv-detail-title tier-${item.qualityTier}">${item.nameId}</h3>
          ${domainBadgeHtml}
        </div>
        <div class="inv-detail-meta">${typeLabel} · Kualitas ${tierInfo.nameId} · Jumlah ${item.quantity}</div>
        ${durHtml}
        ${gearStatsHtml}
      </div>
      <p class="inv-detail-desc">${item.descriptionId || ''}</p>
      <div>
        <h4 class="inv-section-heading">${UI_TEXT_ID.INV_ATTR_TITLE}</h4>
        <div class="attr-table">
          ${attrRowsHtml}
        </div>
      </div>
      <div>
        <h4 class="inv-section-heading">${UI_TEXT_ID.INV_TRAIT_TITLE}</h4>
        <div class="trait-list">${traitsHtml}</div>
      </div>
      <div class="inv-detail-actions">
        ${
          item.itemType === 'consumable'
            ? `<button type="button" class="inv-btn primary" id="btn-item-use">${UI_TEXT_ID.INV_BTN_USE}</button>`
            : ''
        }
        ${
          item.itemType === 'equipment' && item.equipSlot
            ? `<button type="button" class="inv-btn primary" id="btn-item-equip">${UI_TEXT_ID.INV_BTN_EQUIP}</button>`
            : ''
        }
        <button type="button" class="inv-btn danger" id="btn-item-drop-one">${UI_TEXT_ID.INV_BTN_DROP_ONE}</button>
        ${
          item.quantity > 1
            ? `<button type="button" class="inv-btn danger" id="btn-item-drop-all">${UI_TEXT_ID.INV_BTN_DROP_ALL}</button>`
            : ''
        }
      </div>
    `;

    const btnUse = this.elDetail.querySelector('#btn-item-use');
    if (btnUse) {
      btnUse.addEventListener('click', () => {
        this.dispatcher.dispatch('USE_ITEM', { instanceId: item.instanceId });
      });
    }

    const btnEquip = this.elDetail.querySelector('#btn-item-equip');
    if (btnEquip) {
      btnEquip.addEventListener('click', () => {
        this.dispatcher.dispatch('EQUIP_ITEM', { instanceId: item.instanceId });
      });
    }

    const btnDropOne = this.elDetail.querySelector('#btn-item-drop-one');
    if (btnDropOne) {
      btnDropOne.addEventListener('click', () => {
        this.dispatcher.dispatch('DROP_ITEM', { instanceId: item.instanceId, quantity: 1 });
      });
    }

    const btnDropAll = this.elDetail.querySelector('#btn-item-drop-all');
    if (btnDropAll) {
      btnDropAll.addEventListener('click', () => {
        this.dispatcher.dispatch('DROP_ITEM', {
          instanceId: item.instanceId,
          quantity: item.quantity,
        });
      });
    }
  }
}
