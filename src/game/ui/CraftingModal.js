import { UI_TEXT_ID } from '../data/i18n_id.js';
import { QUALITY_TIERS } from '../data/materials.js';
import { CRAFTING_STATIONS, getAllRecipes, getRecipeById } from '../data/recipes.js';
import { getTraitById } from '../data/traits.js';
import { getItemIconSvg } from './ItemIcons.js';

const ROLE_LABEL_MAP = {
  KOMPONEN_UTAMA: UI_TEXT_ID.CRAFT_ROLE_PRIMARY,
  KOMPONEN_SEKUNDER: UI_TEXT_ID.CRAFT_ROLE_SECONDARY,
  KOMPONEN_PENGIKAT: UI_TEXT_ID.CRAFT_ROLE_BINDING,
  BAHAN_OLAHAN_DASAR: UI_TEXT_ID.CRAFT_ROLE_BASE,
  KATALIS_PEMBAKAR: UI_TEXT_ID.CRAFT_ROLE_FUEL,
};

export class CraftingModal {
  constructor(backdropEl, dispatcher, craftingSystem, getState) {
    this.backdropEl = backdropEl;
    this.dispatcher = dispatcher;
    this.craftingSystem = craftingSystem;
    this.getState = getState;

    this.stationFilter = 'all';
    this.selectedRecipeId = getAllRecipes()[0]?.id || null;
    this.manualSelectionsByRecipe = {}; // recipeId -> { slotId: [{ instanceId, qty }] }

    this._renderScaffold();
    this._cacheElements();
    this._bindEvents();
  }

  _renderScaffold() {
    this.backdropEl.innerHTML = `
      <div class="modal-card craft-modal-card" role="dialog" aria-modal="true" aria-labelledby="craft-modal-title">
        <div class="modal-header">
          <h2 class="modal-title" id="craft-modal-title">${UI_TEXT_ID.CRAFT_TITLE}</h2>
          <button type="button" class="modal-close-btn" id="btn-craft-close">${UI_TEXT_ID.BTN_CLOSE}</button>
        </div>

        <div class="inv-filter-bar" role="tablist">
          <button type="button" class="craft-tab-btn inv-tab-btn active" data-station="all">${UI_TEXT_ID.CRAFT_TAB_ALL}</button>
          <button type="button" class="craft-tab-btn inv-tab-btn" data-station="hand">${UI_TEXT_ID.CRAFT_TAB_HAND}</button>
          <button type="button" class="craft-tab-btn inv-tab-btn" data-station="furnace">${UI_TEXT_ID.CRAFT_TAB_FURNACE}</button>
          <button type="button" class="craft-tab-btn inv-tab-btn" data-station="workbench">${UI_TEXT_ID.CRAFT_TAB_WORKBENCH}</button>
        </div>

        <div class="craft-body">
          <div class="craft-recipe-scroll">
            <div class="craft-recipe-list" id="craft-recipe-list"></div>
          </div>
          <div class="craft-detail-panel" id="craft-detail-panel"></div>
        </div>
      </div>
    `;
  }

  _cacheElements() {
    this.btnClose = this.backdropEl.querySelector('#btn-craft-close');
    this.tabButtons = Array.from(this.backdropEl.querySelectorAll('.craft-tab-btn'));
    this.elRecipeList = this.backdropEl.querySelector('#craft-recipe-list');
    this.elDetailPanel = this.backdropEl.querySelector('#craft-detail-panel');
  }

  _bindEvents() {
    this.btnClose.addEventListener('click', () => this.close());
    this.backdropEl.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    for (const btn of this.tabButtons) {
      btn.addEventListener('click', () => {
        this.stationFilter = btn.dataset.station;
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
    this.backdropEl.classList.add('open');
    this.backdropEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  openStation(station) {
    if (station && ['all', 'hand', 'furnace', 'workbench'].includes(station)) {
      this.stationFilter = station;
      for (const t of this.tabButtons) {
        t.classList.toggle('active', t.dataset.station === station);
      }
      this.selectedRecipeId = null;
    }
    this.open();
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
    const recipes = getAllRecipes().filter(
      (r) => this.stationFilter === 'all' || r.station === this.stationFilter
    );

    if (recipes.length === 0) {
      this.elRecipeList.innerHTML = '';
      this.elDetailPanel.innerHTML = '';
      return;
    }

    if (!this.selectedRecipeId || !recipes.some((r) => r.id === this.selectedRecipeId)) {
      this.selectedRecipeId = recipes[0].id;
    }

    this.elRecipeList.innerHTML = '';
    for (let i = 0; i < recipes.length; i += 1) {
      const recipe = recipes[i];
      const preview = this.craftingSystem.getRecipePreview(
        recipe.id,
        this.manualSelectionsByRecipe[recipe.id],
        true
      );
      const station = CRAFTING_STATIONS[recipe.station];
      const statusText = !preview.stationAvailable
        ? 'Perlu Kamp'
        : preview.isReady
        ? 'Siap Buat'
        : 'Kurang Bahan';
      const statusClass = !preview.stationAvailable
        ? 'warn'
        : preview.isReady
        ? 'ready'
        : 'muted';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `craft-recipe-item${recipe.id === this.selectedRecipeId ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="craft-recipe-icon">${getItemIconSvg(preview.templateDef?.iconKey)}</div>
        <div class="craft-recipe-info">
          <div class="craft-recipe-name">${recipe.nameId}${recipe.outputQty > 1 ? ` x${recipe.outputQty}` : ''}</div>
          <div class="craft-recipe-meta">${station?.nameId || recipe.station} · <span class="craft-status-${statusClass}">${statusText}</span></div>
        </div>
      `;
      card.addEventListener('click', () => {
        this.selectedRecipeId = recipe.id;
        this.render();
      });
      this.elRecipeList.appendChild(card);
    }

    const activeRecipe = getRecipeById(this.selectedRecipeId);
    this._renderDetail(activeRecipe);
  }

  _renderDetail(recipe) {
    if (!recipe) {
      this.elDetailPanel.innerHTML = '';
      return;
    }

    const prefMap = this.manualSelectionsByRecipe[recipe.id] || null;
    const preview = this.craftingSystem.getRecipePreview(recipe.id, prefMap, true);
    const stationDef = CRAFTING_STATIONS[recipe.station];
    const attrs = preview.attributes;
    const tierInfo = QUALITY_TIERS[preview.qualityTier] || QUALITY_TIERS[1];

    const slotsHtml = recipe.slots
      .map((slotDef, idx) => {
        const resolved = preview.resolvedSlots[idx];
        const eligibleStacks = this.craftingSystem.getEligibleBagStacks(slotDef);
        const primarySelectedId = resolved.selections[0]?.item?.instanceId || '';

        const optionsHtml =
          eligibleStacks.length === 0
            ? '<option value="">Tidak ada bahan cocok di Tas</option>'
            : eligibleStacks
                .map((st) => {
                  const qName = QUALITY_TIERS[st.qualityTier]?.nameId || 'Biasa';
                  const selAttr = st.instanceId === primarySelectedId ? ' selected' : '';
                  const traitLabel =
                    st.traits && st.traits.length > 0
                      ? ` · ${st.traits.map((t) => getTraitById(t)?.nameId || t).join(', ')}`
                      : '';
                  return `<option value="${st.instanceId}"${selAttr}>${st.nameId} (${qName} · x${st.quantity}${traitLabel})</option>`;
                })
                .join('');

        const fillSummary = resolved.selections
          .map((s) => `${s.item.nameId} (${QUALITY_TIERS[s.item.qualityTier]?.nameId || 'Biasa'}) x${s.qty}`)
          .join(' + ');

        return `
          <div class="craft-slot-box ${resolved.isComplete ? 'complete' : 'missing'}">
            <div class="craft-slot-top">
              <span><strong>${slotDef.labelId}</strong> <span class="inv-detail-meta">(${ROLE_LABEL_MAP[slotDef.role] || slotDef.role})</span></span>
              <span class="craft-slot-qty">${resolved.assignedQty}/${slotDef.requiredQty}</span>
            </div>
            <select class="craft-slot-select" data-slot-id="${slotDef.slotId}" ${eligibleStacks.length === 0 ? 'disabled' : ''}>
              ${optionsHtml}
            </select>
            ${fillSummary ? `<div class="craft-slot-fill">${fillSummary}</div>` : ''}
          </div>
        `;
      })
      .join('');

    const statsRows = this._buildDerivedStatsRows(recipe, preview.derivedStats);

    let traitsHtml = `<span class="inv-detail-meta">${UI_TEXT_ID.INV_NO_TRAIT}</span>`;
    if (preview.traits.length > 0) {
      traitsHtml = preview.traits
        .map((tid) => {
          const tDef = getTraitById(tid);
          return tDef
            ? `<div><span class="trait-item-name">${tDef.nameId}</span> — <span class="inv-detail-meta">${tDef.descriptionId}</span></div>`
            : '';
        })
        .join('');
    }

    let blockerMsg = '';
    if (!preview.stationAvailable) {
      blockerMsg = UI_TEXT_ID.CRAFT_STATION_BASE_ONLY;
    } else if (!preview.isReady) {
      blockerMsg = UI_TEXT_ID.CRAFT_MISSING_MATERIAL;
    }

    this.elDetailPanel.innerHTML = `
      <div class="craft-detail-head">
        <div>
          <h3 class="inv-detail-title tier-${preview.qualityTier}">${recipe.nameId}${recipe.outputQty > 1 ? ` x${recipe.outputQty}` : ''}</h3>
          <div class="inv-detail-meta">${stationDef?.nameId || recipe.station} · Estimasi Kualitas ${tierInfo.nameId}</div>
        </div>
        <button type="button" class="modal-close-btn" id="btn-craft-autofill">${UI_TEXT_ID.CRAFT_BTN_AUTOFILL}</button>
      </div>

      <div>
        <h4 class="inv-section-heading">${UI_TEXT_ID.CRAFT_SLOTS_TITLE}</h4>
        <div class="craft-slots-list">${slotsHtml}</div>
      </div>

      <div class="craft-preview-box">
        <h4 class="inv-section-heading">${UI_TEXT_ID.CRAFT_PREVIEW_TITLE}</h4>
        <div class="craft-preview-grid">
          <div class="attr-table">
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KEKERASAN}</span><span>${attrs.kekerasan.toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KETANGGUHAN}</span><span>${attrs.ketangguhan.toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KETAJAMAN}</span><span>${attrs.ketajaman.toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KELENTURAN}</span><span>${attrs.kelenturan.toFixed(2)}</span></div>
            <div class="attr-row"><span>${UI_TEXT_ID.ATTR_KEMURNIAN}</span><span>${attrs.kemurnian.toFixed(2)}</span></div>
          </div>
          <div class="attr-table">
            ${statsRows}
          </div>
        </div>
        <div style="margin-top: 6px;">
          <h4 class="inv-section-heading">${UI_TEXT_ID.INV_TRAIT_TITLE}</h4>
          <div class="trait-list">${traitsHtml}</div>
        </div>
      </div>

      <div class="craft-action-bar">
        ${blockerMsg ? `<div class="craft-blocker-msg">${blockerMsg}</div>` : '<div></div>'}
        <button type="button" class="inv-btn primary" id="btn-craft-execute" ${!preview.stationAvailable || !preview.isReady ? 'disabled' : ''}>
          ${UI_TEXT_ID.CRAFT_BTN_MAKE}
        </button>
      </div>
    `;

    const selects = this.elDetailPanel.querySelectorAll('.craft-slot-select');
    for (const selEl of selects) {
      selEl.addEventListener('change', () => {
        const slotId = selEl.dataset.slotId;
        const chosenId = selEl.value;
        if (!this.manualSelectionsByRecipe[recipe.id]) {
          this.manualSelectionsByRecipe[recipe.id] = {};
        }
        if (chosenId) {
          const slotDef = recipe.slots.find((s) => s.slotId === slotId);
          this.manualSelectionsByRecipe[recipe.id][slotId] = [
            { instanceId: chosenId, qty: slotDef?.requiredQty || 1 },
          ];
        } else {
          delete this.manualSelectionsByRecipe[recipe.id][slotId];
        }
        this.render();
      });
    }

    const btnAutofill = this.elDetailPanel.querySelector('#btn-craft-autofill');
    if (btnAutofill) {
      btnAutofill.addEventListener('click', () => {
        delete this.manualSelectionsByRecipe[recipe.id];
        this.render();
      });
    }

    const btnExecute = this.elDetailPanel.querySelector('#btn-craft-execute');
    if (btnExecute) {
      btnExecute.addEventListener('click', () => {
        const res = this.dispatcher.dispatch('CRAFT_ITEM', {
          recipeId: recipe.id,
          slotSelections: this.manualSelectionsByRecipe[recipe.id] || null,
        });
        if (res?.ok) {
          this.render();
        }
      });
    }
  }

  _buildDerivedStatsRows(recipe, stats) {
    if (recipe.outputCategory === 'weapon' || recipe.outputCategory === 'tool') {
      return `
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_DAMAGE}</span><span>${stats.damage}</span></div>
        ${recipe.outputCategory === 'tool' ? `<div class="attr-row"><span>${UI_TEXT_ID.STAT_TOOL_POWER}</span><span>${stats.toolPower}</span></div>` : ''}
        <div class="attr-row"><span>${UI_TEXT_ID.INV_DURABILITY}</span><span>${stats.maxDurability}</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_ATTACK_SPEED}</span><span>${Number(stats.attackSpeed).toFixed(2)}x</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_CRIT}</span><span>${Number(stats.critChancePct).toFixed(1)}%</span></div>
      `;
    }
    if (recipe.outputCategory === 'armor') {
      return `
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_DEFENSE}</span><span>+${stats.defense}</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_MAX_HP}</span><span>+${stats.bonusMaxHp}</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_MOVE_SPEED}</span><span>+${Number(stats.moveSpeedBonusPct).toFixed(1)}%</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.INV_DURABILITY}</span><span>${stats.maxDurability}</span></div>
        ${stats.extraSlots ? `<div class="attr-row"><span>${UI_TEXT_ID.STAT_BAG_CAP}</span><span>+${stats.extraSlots} slot</span></div>` : ''}
      `;
    }
    if (recipe.outputCategory === 'consumable') {
      return `
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_HEAL}</span><span>+${stats.healHp}</span></div>
        <div class="attr-row"><span>${UI_TEXT_ID.STAT_WELL_FED}</span><span>${stats.wellFedDurationSec} dtk</span></div>
      `;
    }
    return `
      <div class="attr-row"><span>Tipe Hasil</span><span>Bahan Olahan</span></div>
      <div class="attr-row"><span>Jumlah</span><span>${recipe.outputQty || 1} unit</span></div>
    `;
  }
}
