import { GAME_CONFIG } from '../config/gameConfig.js';
import { UI_TEXT_ID } from '../data/i18n_id.js';
import { getItemIconSvg } from './ItemIcons.js';
import { bindSafeBackdropClose } from './modalUtils.js';

export class HudView {
  constructor(rootEl, dispatcher) {
    this.rootEl = rootEl;
    this.dispatcher = dispatcher;
    this._toastTimer = null;
    this._confirmReset = false;
    this._settingsOpenedAtMs = 0;
    this._hudCache = {
      zoneText: null,
      levelText: null,
      wellFedActive: null,
      wellFedText: null,
      hpWidth: null,
      hpText: null,
      stWidth: null,
      stText: null,
      xpWidth: null,
      xpText: null,
      invText: null,
      dodgeCooldown: null,
      buildActive: null,
      actionText: null,
      actionClass: null,
      secondarySig: '',
      floatingMenuSig: '',
      floatingMenuPos: '',
    };
    this._quickSlotCache = [
      { key: null, qty: null, instanceId: null },
      { key: null, qty: null, instanceId: null },
    ];

    this._renderDOM();
    this._cacheElements();
    this._bindModalEvents();
  }

  _renderDOM() {
    this.rootEl.innerHTML = `
      <div class="hud-top-row">
        <div class="hud-vitals-panel">
          <div class="hud-zone-header">
            <h1 class="hud-zone-title" id="hud-zone-title">${UI_TEXT_ID.ZONE_BASE}</h1>
            <span class="hud-level-badge" id="hud-level-badge">${UI_TEXT_ID.HUD_LEVEL} 1</span>
            <span class="hud-well-fed" id="hud-well-fed">${UI_TEXT_ID.HUD_WELL_FED}</span>
          </div>
          <div class="vital-row">
            <span class="vital-label">${UI_TEXT_ID.HUD_HP}</span>
            <div class="vital-track"><div class="vital-fill hp" id="hud-hp-fill" style="width:100%"></div></div>
            <span class="vital-value" id="hud-hp-val">100/100</span>
          </div>
          <div class="vital-row">
            <span class="vital-label">${UI_TEXT_ID.HUD_STAMINA}</span>
            <div class="vital-track"><div class="vital-fill stamina" id="hud-stamina-fill" style="width:100%"></div></div>
            <span class="vital-value" id="hud-stamina-val">100/100</span>
          </div>
          <div class="vital-row xp-row">
            <span class="vital-label">XP</span>
            <div class="vital-track xp-track"><div class="vital-fill xp" id="hud-xp-fill" style="width:0%"></div></div>
            <span class="vital-value" id="hud-xp-val">0/100</span>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="minimap-box" aria-label="Peta Mini">
            <canvas class="minimap-canvas" id="hud-minimap" width="72" height="72"></canvas>
          </div>
          <button type="button" class="hud-icon-btn" id="btn-open-inventory">${UI_TEXT_ID.BTN_INVENTORY} (0/20)</button>
          <button type="button" class="hud-icon-btn" id="btn-open-crafting">${UI_TEXT_ID.BTN_CRAFTING}</button>
          <button type="button" class="hud-icon-btn" id="btn-open-equipment">${UI_TEXT_ID.BTN_EQUIPMENT}</button>
          <button type="button" class="hud-icon-btn" id="btn-open-build">${UI_TEXT_ID.BTN_BUILD}</button>
          <button type="button" class="hud-icon-btn" id="btn-open-settings">${UI_TEXT_ID.BTN_SETTINGS}</button>
        </div>
      </div>

      <div class="hud-bottom-row">
        <div class="joystick-zone" id="joystick-zone">
          <div class="joystick-base" id="joystick-base">
            <div class="joystick-knob" id="joystick-knob"></div>
          </div>
        </div>

        <div class="action-cluster">
          <div class="quick-slots-col">
            <button type="button" class="btn-quick-slot empty" id="btn-quick-1" title="Slot Cepat 1 (Tombol 1)">
              <span class="quick-slot-icon">-</span>
              <span class="quick-slot-qty"></span>
            </button>
            <button type="button" class="btn-quick-slot empty" id="btn-quick-2" title="Slot Cepat 2 (Tombol 2)">
              <span class="quick-slot-icon">-</span>
              <span class="quick-slot-qty"></span>
            </button>
          </div>
          <button type="button" class="btn-dodge" id="btn-dodge">${UI_TEXT_ID.BTN_DODGE}</button>
          <div class="primary-action-wrap">
            <div class="secondary-actions-arc" id="secondary-actions" aria-label="Aksi Tambahan"></div>
            <button type="button" class="btn-primary-action" id="btn-action">${UI_TEXT_ID.BTN_ACTION_DEFAULT}</button>
          </div>
        </div>
      </div>

      <div class="hud-toast" id="hud-toast" role="status" aria-live="polite"></div>

      <div class="floating-node-menu" id="floating-node-menu" aria-hidden="true"></div>

      <div class="build-toolbar" id="build-toolbar" aria-hidden="true"></div>

      <div class="modal-backdrop" id="inventory-modal" aria-hidden="true"></div>
      <div class="modal-backdrop" id="crafting-modal" aria-hidden="true"></div>
      <div class="modal-backdrop" id="equipment-modal" aria-hidden="true"></div>
      <div class="modal-backdrop" id="chest-modal" aria-hidden="true"></div>

      <div class="modal-backdrop" id="settings-modal" aria-hidden="true">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div class="modal-header">
            <h2 class="modal-title" id="settings-title">${UI_TEXT_ID.SETTINGS_TITLE}</h2>
            <button type="button" class="modal-close-btn" id="btn-close-settings">${UI_TEXT_ID.BTN_CLOSE}</button>
          </div>

          <div class="modal-section">
            <span class="modal-label">${UI_TEXT_ID.SETTINGS_FPS_LABEL}</span>
            <div class="segmented-row">
              <button type="button" class="seg-btn active" id="btn-fps-30">${UI_TEXT_ID.SETTINGS_FPS_30}</button>
              <button type="button" class="seg-btn" id="btn-fps-60">${UI_TEXT_ID.SETTINGS_FPS_60}</button>
            </div>
          </div>

          <div class="modal-section">
            <span class="modal-label">${UI_TEXT_ID.SETTINGS_JOYSTICK_LABEL}</span>
            <div class="segmented-row">
              <button type="button" class="seg-btn active" id="btn-joy-fixed">${UI_TEXT_ID.SETTINGS_JOYSTICK_FIXED}</button>
              <button type="button" class="seg-btn" id="btn-joy-dynamic">${UI_TEXT_ID.SETTINGS_JOYSTICK_DYNAMIC}</button>
            </div>
          </div>

          <button type="button" class="modal-action-btn" id="btn-return-base">${UI_TEXT_ID.BTN_RETURN_BASE}</button>

          <div class="modal-section" style="margin-bottom:0">
            <span class="modal-label">${UI_TEXT_ID.SETTINGS_DATA_LABEL}</span>
            <button type="button" class="modal-action-btn danger" id="btn-reset-save" style="margin-bottom:0">${UI_TEXT_ID.BTN_RESET_SAVE}</button>
          </div>
        </div>
      </div>
    `;
  }

  _cacheElements() {
    this.elZoneTitle = this.rootEl.querySelector('#hud-zone-title');
    this.elLevelBadge = this.rootEl.querySelector('#hud-level-badge');
    this.elWellFed = this.rootEl.querySelector('#hud-well-fed');
    this.elHpFill = this.rootEl.querySelector('#hud-hp-fill');
    this.elHpVal = this.rootEl.querySelector('#hud-hp-val');
    this.elStaminaFill = this.rootEl.querySelector('#hud-stamina-fill');
    this.elStaminaVal = this.rootEl.querySelector('#hud-stamina-val');
    this.elXpFill = this.rootEl.querySelector('#hud-xp-fill');
    this.elXpVal = this.rootEl.querySelector('#hud-xp-val');

    this.elMinimap = this.rootEl.querySelector('#hud-minimap');
    this.minimapCtx = this.elMinimap.getContext('2d');

    this.joystickZone = this.rootEl.querySelector('#joystick-zone');
    this.joystickBase = this.rootEl.querySelector('#joystick-base');
    this.joystickKnob = this.rootEl.querySelector('#joystick-knob');

    this.btnQuick1 = this.rootEl.querySelector('#btn-quick-1');
    this.btnQuick2 = this.rootEl.querySelector('#btn-quick-2');
    this.quickSlotViews = [
      {
        btn: this.btnQuick1,
        iconEl: this.btnQuick1.querySelector('.quick-slot-icon'),
        qtyEl: this.btnQuick1.querySelector('.quick-slot-qty'),
      },
      {
        btn: this.btnQuick2,
        iconEl: this.btnQuick2.querySelector('.quick-slot-icon'),
        qtyEl: this.btnQuick2.querySelector('.quick-slot-qty'),
      },
    ];
    this.btnDodge = this.rootEl.querySelector('#btn-dodge');
    this.elSecondaryActions = this.rootEl.querySelector('#secondary-actions');
    this.btnAction = this.rootEl.querySelector('#btn-action');
    this.btnOpenInventory = this.rootEl.querySelector('#btn-open-inventory');
    this.btnOpenCrafting = this.rootEl.querySelector('#btn-open-crafting');
    this.btnOpenEquipment = this.rootEl.querySelector('#btn-open-equipment');
    this.btnOpenBuild = this.rootEl.querySelector('#btn-open-build');
    this.elToast = this.rootEl.querySelector('#hud-toast');
    this.elFloatingNodeMenu = this.rootEl.querySelector('#floating-node-menu');
    this.buildToolbarEl = this.rootEl.querySelector('#build-toolbar');

    this.inventoryModalBackdrop = this.rootEl.querySelector('#inventory-modal');
    this.craftingModalBackdrop = this.rootEl.querySelector('#crafting-modal');
    this.equipmentModalBackdrop = this.rootEl.querySelector('#equipment-modal');
    this.chestModalBackdrop = this.rootEl.querySelector('#chest-modal');
    this.settingsModal = this.rootEl.querySelector('#settings-modal');
    this.btnOpenSettings = this.rootEl.querySelector('#btn-open-settings');
    this.btnCloseSettings = this.rootEl.querySelector('#btn-close-settings');
    this.btnFps30 = this.rootEl.querySelector('#btn-fps-30');
    this.btnFps60 = this.rootEl.querySelector('#btn-fps-60');
    this.btnJoyFixed = this.rootEl.querySelector('#btn-joy-fixed');
    this.btnJoyDynamic = this.rootEl.querySelector('#btn-joy-dynamic');
    this.btnReturnBase = this.rootEl.querySelector('#btn-return-base');
    this.btnResetSave = this.rootEl.querySelector('#btn-reset-save');
  }

  _bindModalEvents() {
    this.btnOpenSettings.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._confirmReset = false;
      this._settingsOpenedAtMs = Date.now();
      this.btnResetSave.textContent = UI_TEXT_ID.BTN_RESET_SAVE;
      this.settingsModal.classList.add('open');
      this.settingsModal.setAttribute('aria-hidden', 'false');
    });

    this.btnCloseSettings.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.closeSettings();
    });
    bindSafeBackdropClose(
      this.settingsModal,
      () => this._settingsOpenedAtMs,
      () => this.closeSettings()
    );

    this.btnFps30.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_TARGET_FPS', { fps: 30 });
      this.syncSettingsButtons(30, null);
    });

    this.btnFps60.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_TARGET_FPS', { fps: 60 });
      this.syncSettingsButtons(60, null);
    });

    this.btnJoyFixed.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_JOYSTICK_MODE', { mode: 'fixed' });
      this.syncSettingsButtons(null, 'fixed');
    });

    this.btnJoyDynamic.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_JOYSTICK_MODE', { mode: 'dynamic' });
      this.syncSettingsButtons(null, 'dynamic');
    });

    this.btnReturnBase.addEventListener('click', () => {
      this.dispatcher.dispatch('RETURN_TO_BASE');
      this.closeSettings();
      this.showToast(UI_TEXT_ID.TOAST_RETURNED_BASE);
    });

    this.btnResetSave.addEventListener('click', () => {
      if (!this._confirmReset) {
        this._confirmReset = true;
        this.btnResetSave.textContent = UI_TEXT_ID.BTN_CONFIRM_RESET;
        return;
      }
      this._confirmReset = false;
      this.closeSettings();
      this.showToast(UI_TEXT_ID.TOAST_SAVE_RESET);
      this.dispatcher.dispatch('RESET_SAVE_DATA');
    });
  }

  syncSettingsButtons(targetFps, joystickMode) {
    if (targetFps !== null) {
      this.btnFps30.classList.toggle('active', targetFps === 30);
      this.btnFps60.classList.toggle('active', targetFps === 60);
    }
    if (joystickMode !== null) {
      this.btnJoyFixed.classList.toggle('active', joystickMode === 'fixed');
      this.btnJoyDynamic.classList.toggle('active', joystickMode === 'dynamic');
    }
  }

  closeSettings() {
    this.settingsModal.classList.remove('open');
    this.settingsModal.setAttribute('aria-hidden', 'true');
  }

  showToast(message) {
    this.elToast.textContent = message;
    this.elToast.classList.add('visible');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.elToast.classList.remove('visible');
    }, 1900);
  }

  updateHud(gameState, usedSlots) {
    const p = gameState.player;
    const c = this._hudCache;

    const zoneMap = {
      homestead_base: UI_TEXT_ID.ZONE_BASE,
      outland_woods: UI_TEXT_ID.ZONE_FOREST,
      deep_forest: UI_TEXT_ID.ZONE_DEEP_FOREST,
      iron_hills: UI_TEXT_ID.ZONE_IRON_HILLS,
    };
    const zoneText = zoneMap[p.zoneId] || UI_TEXT_ID.ZONE_FOREST;
    if (c.zoneText !== zoneText) {
      c.zoneText = zoneText;
      this.elZoneTitle.textContent = zoneText;
    }

    const levelText = `${UI_TEXT_ID.HUD_LEVEL} ${p.level || 1}`;
    if (c.levelText !== levelText) {
      c.levelText = levelText;
      this.elLevelBadge.textContent = levelText;
    }

    const now = Date.now();
    const wellFedActive = p.wellFedUntilMs > now;
    if (c.wellFedActive !== wellFedActive) {
      c.wellFedActive = wellFedActive;
      this.elWellFed.classList.toggle('active', wellFedActive);
    }
    if (wellFedActive) {
      const remSec = Math.ceil((p.wellFedUntilMs - now) / 1000);
      const wellFedText = `${UI_TEXT_ID.HUD_WELL_FED} · ${remSec}d`;
      if (c.wellFedText !== wellFedText) {
        c.wellFedText = wellFedText;
        this.elWellFed.textContent = wellFedText;
      }
    } else if (c.wellFedText !== '') {
      c.wellFedText = '';
    }

    const hpNow = Math.round(p.hp);
    const hpMax = Math.round(p.maxHp);
    const stNow = Math.round(p.stamina);
    const stMax = Math.round(p.maxStamina);
    const xpNow = Math.round(p.xp || 0);
    const xpMax = Math.max(1, Math.round(p.xpToNext || 100));

    const hpWidth = `${Math.round(Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) * 10) / 10}%`;
    const hpText = `${hpNow}/${hpMax}`;
    if (c.hpWidth !== hpWidth) {
      c.hpWidth = hpWidth;
      this.elHpFill.style.width = hpWidth;
    }
    if (c.hpText !== hpText) {
      c.hpText = hpText;
      this.elHpVal.textContent = hpText;
    }

    const stWidth = `${Math.round(Math.max(0, Math.min(100, (p.stamina / p.maxStamina) * 100)) * 10) / 10}%`;
    const stText = `${stNow}/${stMax}`;
    if (c.stWidth !== stWidth) {
      c.stWidth = stWidth;
      this.elStaminaFill.style.width = stWidth;
    }
    if (c.stText !== stText) {
      c.stText = stText;
      this.elStaminaVal.textContent = stText;
    }

    const xpWidth = `${Math.round(Math.max(0, Math.min(100, (xpNow / xpMax) * 100)) * 10) / 10}%`;
    const xpText = `${xpNow}/${xpMax}`;
    if (c.xpWidth !== xpWidth) {
      c.xpWidth = xpWidth;
      this.elXpFill.style.width = xpWidth;
    }
    if (c.xpText !== xpText) {
      c.xpText = xpText;
      this.elXpVal.textContent = xpText;
    }

    const invText = `${UI_TEXT_ID.BTN_INVENTORY} (${usedSlots}/${gameState.inventory.capacity})`;
    if (c.invText !== invText) {
      c.invText = invText;
      this.btnOpenInventory.textContent = invText;
    }

    const dodgeCooldown = p.dodgeCooldownMs > 0 || p.stamina < GAME_CONFIG.DODGE_STAMINA_COST;
    if (c.dodgeCooldown !== dodgeCooldown) {
      c.dodgeCooldown = dodgeCooldown;
      this.btnDodge.classList.toggle('on-cooldown', dodgeCooldown);
    }

    const bm = gameState.base?.buildMode;
    const buildActive = Boolean(bm?.active);
    if (this.btnOpenBuild && c.buildActive !== buildActive) {
      c.buildActive = buildActive;
      this.btnOpenBuild.classList.toggle('active', buildActive);
    }

    const defaultAttackLabel =
      p.derivedStats?.weaponSubtype === 'ranged'
        ? UI_TEXT_ID.BTN_ACTION_SHOOT
        : UI_TEXT_ID.BTN_ACTION_ATTACK;
    let nextActionText = defaultAttackLabel;
    let nextActionClass = '';
    let secActions = [];
    if (bm?.active) {
      nextActionText = UI_TEXT_ID.BUILD_PLACE_BTN;
      if (bm.isValid) {
        nextActionClass = 'has-structure-target';
      }
    } else if (p.nearbyEnemy) {
      nextActionText = defaultAttackLabel;
      nextActionClass = 'has-combat-target';
    } else if (p.nearbyStructure) {
      const s = p.nearbyStructure;
      if (s.category === 'door') {
        nextActionText = s.isOpen
          ? UI_TEXT_ID.BTN_INTERACT_DOOR_CLOSE
          : UI_TEXT_ID.BTN_INTERACT_DOOR_OPEN;
      } else if (s.category === 'storage') {
        nextActionText = UI_TEXT_ID.BTN_INTERACT_CHEST;
      } else if (s.stationType === 'prep_table') {
        nextActionText = UI_TEXT_ID.BTN_INTERACT_PREP_TABLE;
      } else if (s.stationType === 'furnace') {
        nextActionText = UI_TEXT_ID.BTN_INTERACT_FURNACE;
      } else if (s.stationType === 'workbench') {
        nextActionText = UI_TEXT_ID.BTN_INTERACT_WORKBENCH;
      } else {
        nextActionText = UI_TEXT_ID.BTN_ACTION_DEFAULT;
      }
      nextActionClass = 'has-structure-target';
    } else if (p.nearbyTarget) {
      const actionMap = {
        chop: UI_TEXT_ID.BTN_ACTION_CHOP,
        mine: UI_TEXT_ID.BTN_ACTION_MINE,
        gather: UI_TEXT_ID.BTN_ACTION_GATHER,
      };
      const nodeActions = Array.isArray(p.nearbyTarget.actions) ? p.nearbyTarget.actions : [];
      const primaryAct = nodeActions.find((a) => a.isPrimary);
      secActions = nodeActions.filter((a) => !a.isPrimary && a.remaining > 0);
      nextActionText =
        (primaryAct && primaryAct.labelId) ||
        actionMap[p.nearbyTarget.actionType] ||
        UI_TEXT_ID.BTN_ACTION_DEFAULT;
      nextActionClass = 'has-target';
    }

    if (c.actionClass !== nextActionClass) {
      c.actionClass = nextActionClass;
      this.btnAction.classList.remove('has-target', 'has-combat-target', 'has-structure-target');
      if (nextActionClass) {
        this.btnAction.classList.add(nextActionClass);
      }
    }
    if (c.actionText !== nextActionText) {
      c.actionText = nextActionText;
      this.btnAction.textContent = nextActionText;
    }

    const nextSecondarySig =
      secActions.length > 0
        ? secActions.map((a) => `${a.id}:${a.remaining}`).join('|')
        : '';
    if (this.elSecondaryActions && c.secondarySig !== nextSecondarySig) {
      c.secondarySig = nextSecondarySig;
      if (!nextSecondarySig) {
        this.elSecondaryActions.innerHTML = '';
        this.elSecondaryActions.classList.remove('open');
      } else {
        const iconMap = {
          gather_branch: 'icon_branch',
          gather_leaf: 'icon_leaf',
          gather_pebble: 'icon_flint',
        };
        const shortLabelMap = {
          gather_branch: 'Ranting',
          gather_leaf: 'Daun',
          gather_pebble: 'Serpihan',
        };
        this.elSecondaryActions.innerHTML = secActions
          .map(
            (act) => `
            <button type="button" class="btn-secondary-action" data-action-id="${act.id}" title="${act.labelId}">
              <span class="sec-action-icon">${getItemIconSvg(iconMap[act.id] || 'icon_stone')}</span>
              <span class="sec-action-label">${shortLabelMap[act.id] || act.labelId}</span>
              <span class="sec-action-charges">${act.remaining}</span>
            </button>`
          )
          .join('');
        this.elSecondaryActions.classList.add('open');
      }
    }

    this._syncQuickSlots(gameState.inventory.items);
    this._syncFloatingNodeMenu(gameState.uiFlags?.floatingNodeMenu || null);
  }

  _syncFloatingNodeMenu(menu) {
    if (!this.elFloatingNodeMenu) return;
    const c = this._hudCache;
    const actions = menu && Array.isArray(menu.actions) ? menu.actions : [];
    const nextSig =
      menu && actions.length > 0
        ? `${menu.propId}|${menu.title || ''}|${actions
            .map((a) => `${a.id}:${a.remaining ?? 'p'}`)
            .join(',')}`
        : '';

    if (c.floatingMenuSig === nextSig) return;
    c.floatingMenuSig = nextSig;

    if (!nextSig) {
      this.elFloatingNodeMenu.classList.remove('open');
      this.elFloatingNodeMenu.setAttribute('aria-hidden', 'true');
      this.elFloatingNodeMenu.innerHTML = '';
      c.floatingMenuPos = '';
      return;
    }

    const iconMap = {
      chop_trunk: 'icon_axe',
      mine_core: 'icon_pickaxe',
      gather_branch: 'icon_branch',
      gather_leaf: 'icon_leaf',
      gather_pebble: 'icon_flint',
    };
    const fallbackByType = {
      chop: 'icon_axe',
      mine: 'icon_pickaxe',
      gather: 'icon_herb',
    };

    const buttonsHtml = actions
      .map((act) => {
        const iconKey = iconMap[act.id] || fallbackByType[act.actionType] || 'icon_stone';
        const label =
          act.labelId ||
          (act.actionType === 'chop'
            ? UI_TEXT_ID.BTN_ACTION_CHOP
            : act.actionType === 'mine'
            ? UI_TEXT_ID.BTN_ACTION_MINE
            : UI_TEXT_ID.BTN_ACTION_GATHER);
        const chargesHtml =
          !act.isPrimary && typeof act.remaining === 'number'
            ? `<span class="floating-menu-charges">${act.remaining}</span>`
            : '';
        return `
          <button type="button" class="floating-menu-btn${act.isPrimary ? ' primary' : ''}" data-action-id="${act.id}">
            <span class="floating-menu-icon">${getItemIconSvg(iconKey)}</span>
            <span class="floating-menu-label">${label}</span>
            ${chargesHtml}
          </button>
        `;
      })
      .join('');

    this.elFloatingNodeMenu.innerHTML = `
      <div class="floating-menu-head">${menu.title || 'Sumber Daya'}</div>
      <div class="floating-menu-actions">${buttonsHtml}</div>
    `;
    c.floatingMenuPos = '';
    this.elFloatingNodeMenu.classList.add('open');
    this.elFloatingNodeMenu.setAttribute('aria-hidden', 'false');
  }

  updateFloatingMenuPosition(screenX, screenY) {
    if (!this.elFloatingNodeMenu || !this._hudCache.floatingMenuSig) return;
    const vw = (typeof window !== 'undefined' ? window.innerWidth : 800) || 800;
    const vh = (typeof window !== 'undefined' ? window.innerHeight : 420) || 420;
    const clampedX = Math.round(Math.max(96, Math.min(vw - 96, screenX)));
    const clampedY = Math.round(Math.max(84, Math.min(vh - 20, screenY)));
    const posKey = `${clampedX},${clampedY}`;
    if (this._hudCache.floatingMenuPos !== posKey) {
      this._hudCache.floatingMenuPos = posKey;
      this.elFloatingNodeMenu.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
    }
  }

  _syncQuickSlots(items) {
    let slot0 = null;
    let slot1 = null;
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (it.containerId === 'player_bag' && it.itemType === 'consumable' && it.quantity > 0) {
        if (!slot0) {
          slot0 = it;
        } else {
          slot1 = it;
          break;
        }
      }
    }

    for (let i = 0; i < 2; i += 1) {
      const item = i === 0 ? slot0 : slot1;
      const view = this.quickSlotViews[i];
      const prev = this._quickSlotCache[i];
      const nextKey = item ? item.iconKey : '__empty__';
      const nextQty = item ? item.quantity : 0;
      const nextInstanceId = item ? item.instanceId : null;

      if (prev.key !== nextKey) {
        prev.key = nextKey;
        if (item) {
          view.btn.classList.remove('empty');
          view.iconEl.innerHTML = getItemIconSvg(item.iconKey);
        } else {
          view.btn.classList.add('empty');
          view.iconEl.textContent = String(i + 1);
        }
      }

      if (prev.instanceId !== nextInstanceId) {
        prev.instanceId = nextInstanceId;
        if (nextInstanceId) {
          view.btn.dataset.instanceId = nextInstanceId;
        } else {
          delete view.btn.dataset.instanceId;
        }
      }

      if (prev.qty !== nextQty || (!item && prev.key !== nextKey)) {
        prev.qty = nextQty;
        if (item) {
          view.qtyEl.textContent = `x${item.quantity}`;
          view.btn.title = `${item.nameId} (${item.quantity})`;
        } else {
          view.qtyEl.textContent = '';
          view.btn.title = UI_TEXT_ID.QUICK_SLOT_EMPTY;
        }
      }
    }
  }

  updateMinimap(gameState) {
    const ctx = this.minimapCtx;
    const size = 72;
    const cell = size / GAME_CONFIG.WORLD_CHUNKS_X;

    ctx.clearRect(0, 0, size, size);

    for (let cy = 0; cy < GAME_CONFIG.WORLD_CHUNKS_Y; cy += 1) {
      for (let cx = 0; cx < GAME_CONFIG.WORLD_CHUNKS_X; cx += 1) {
        const isBase = cx === GAME_CONFIG.BASE_CHUNK_X && cy === GAME_CONFIG.BASE_CHUNK_Y;
        const cheb = Math.max(
          Math.abs(cx - GAME_CONFIG.BASE_CHUNK_X),
          Math.abs(cy - GAME_CONFIG.BASE_CHUNK_Y)
        );
        const isIronHills =
          !isBase &&
          cheb > 1 &&
          (cy === 0 || (cx === GAME_CONFIG.WORLD_CHUNKS_X - 1 && cy < GAME_CONFIG.WORLD_CHUNKS_Y - 1));
        const isDeepForest = !isBase && cheb > 1 && !isIronHills;
        const isActive =
          Math.abs(cx - gameState.player.currentChunkX) <= 1 &&
          Math.abs(cy - gameState.player.currentChunkY) <= 1;

        if (isBase) {
          ctx.fillStyle = '#1f5e42';
        } else if (isIronHills) {
          ctx.fillStyle = isActive ? '#6b5e4c' : '#473e33';
        } else if (isDeepForest) {
          ctx.fillStyle = isActive ? '#1b472c' : '#132c1d';
        } else if (isActive) {
          ctx.fillStyle = '#325238';
        } else {
          ctx.fillStyle = '#203324';
        }
        ctx.fillRect(cx * cell + 0.5, cy * cell + 0.5, cell - 1, cell - 1);
      }
    }

    const worldSpan = GAME_CONFIG.WORLD_CHUNKS_X * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    const dotX = (gameState.player.x / worldSpan) * size;
    const dotY = (gameState.player.y / worldSpan) * size;

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
