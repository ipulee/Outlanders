import { GAME_CONFIG } from '../config/gameConfig.js';
import { UI_TEXT_ID } from '../data/i18n_id.js';

export class HudView {
  constructor(rootEl, dispatcher) {
    this.rootEl = rootEl;
    this.dispatcher = dispatcher;
    this._toastTimer = null;

    this._renderDOM();
    this._cacheElements();
    this._bindModalEvents();
  }

  _renderDOM() {
    this.rootEl.innerHTML = `
      <div class="hud-top-row">
        <div class="hud-vitals-panel">
          <h1 class="hud-zone-title" id="hud-zone-title">${UI_TEXT_ID.ZONE_BASE}</h1>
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
        </div>

        <div class="hud-top-right">
          <div class="minimap-box" aria-label="Peta Mini">
            <canvas class="minimap-canvas" id="hud-minimap" width="72" height="72"></canvas>
          </div>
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
          <button type="button" class="btn-dodge" id="btn-dodge">${UI_TEXT_ID.BTN_DODGE}</button>
          <button type="button" class="btn-primary-action" id="btn-action">${UI_TEXT_ID.BTN_ACTION_DEFAULT}</button>
        </div>
      </div>

      <div class="hud-toast" id="hud-toast" role="status" aria-live="polite"></div>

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
        </div>
      </div>
    `;
  }

  _cacheElements() {
    this.elZoneTitle = this.rootEl.querySelector('#hud-zone-title');
    this.elHpFill = this.rootEl.querySelector('#hud-hp-fill');
    this.elHpVal = this.rootEl.querySelector('#hud-hp-val');
    this.elStaminaFill = this.rootEl.querySelector('#hud-stamina-fill');
    this.elStaminaVal = this.rootEl.querySelector('#hud-stamina-val');

    this.elMinimap = this.rootEl.querySelector('#hud-minimap');
    this.minimapCtx = this.elMinimap.getContext('2d');

    this.joystickZone = this.rootEl.querySelector('#joystick-zone');
    this.joystickBase = this.rootEl.querySelector('#joystick-base');
    this.joystickKnob = this.rootEl.querySelector('#joystick-knob');

    this.btnDodge = this.rootEl.querySelector('#btn-dodge');
    this.btnAction = this.rootEl.querySelector('#btn-action');
    this.elToast = this.rootEl.querySelector('#hud-toast');

    this.settingsModal = this.rootEl.querySelector('#settings-modal');
    this.btnOpenSettings = this.rootEl.querySelector('#btn-open-settings');
    this.btnCloseSettings = this.rootEl.querySelector('#btn-close-settings');
    this.btnFps30 = this.rootEl.querySelector('#btn-fps-30');
    this.btnFps60 = this.rootEl.querySelector('#btn-fps-60');
    this.btnJoyFixed = this.rootEl.querySelector('#btn-joy-fixed');
    this.btnJoyDynamic = this.rootEl.querySelector('#btn-joy-dynamic');
    this.btnReturnBase = this.rootEl.querySelector('#btn-return-base');
  }

  _bindModalEvents() {
    this.btnOpenSettings.addEventListener('click', () => {
      this.settingsModal.classList.add('open');
      this.settingsModal.setAttribute('aria-hidden', 'false');
    });

    this.btnCloseSettings.addEventListener('click', () => this.closeSettings());
    this.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.settingsModal) this.closeSettings();
    });

    this.btnFps30.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_TARGET_FPS', { fps: 30 });
      this.btnFps30.classList.add('active');
      this.btnFps60.classList.remove('active');
    });

    this.btnFps60.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_TARGET_FPS', { fps: 60 });
      this.btnFps60.classList.add('active');
      this.btnFps30.classList.remove('active');
    });

    this.btnJoyFixed.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_JOYSTICK_MODE', { mode: 'fixed' });
      this.btnJoyFixed.classList.add('active');
      this.btnJoyDynamic.classList.remove('active');
    });

    this.btnJoyDynamic.addEventListener('click', () => {
      this.dispatcher.dispatch('SET_JOYSTICK_MODE', { mode: 'dynamic' });
      this.btnJoyDynamic.classList.add('active');
      this.btnJoyFixed.classList.remove('active');
    });

    this.btnReturnBase.addEventListener('click', () => {
      this.dispatcher.dispatch('RETURN_TO_BASE');
      this.closeSettings();
      this.showToast(UI_TEXT_ID.TOAST_RETURNED_BASE);
    });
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
    }, 1800);
  }

  updateHud(gameState) {
    const p = gameState.player;
    this.elZoneTitle.textContent =
      p.zoneId === 'homestead_base' ? UI_TEXT_ID.ZONE_BASE : UI_TEXT_ID.ZONE_FOREST;

    const hpNow = Math.round(p.hp);
    const hpMax = Math.round(p.maxHp);
    const stNow = Math.round(p.stamina);
    const stMax = Math.round(p.maxStamina);

    this.elHpFill.style.width = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%`;
    this.elHpVal.textContent = `${hpNow}/${hpMax}`;
    this.elStaminaFill.style.width = `${Math.max(0, Math.min(100, (p.stamina / p.maxStamina) * 100))}%`;
    this.elStaminaVal.textContent = `${stNow}/${stMax}`;

    if (p.dodgeCooldownMs > 0 || p.stamina < GAME_CONFIG.DODGE_STAMINA_COST) {
      this.btnDodge.classList.add('on-cooldown');
    } else {
      this.btnDodge.classList.remove('on-cooldown');
    }

    if (p.nearbyTarget) {
      const actionMap = {
        chop: UI_TEXT_ID.BTN_ACTION_CHOP,
        mine: UI_TEXT_ID.BTN_ACTION_MINE,
        gather: UI_TEXT_ID.BTN_ACTION_GATHER,
      };
      this.btnAction.textContent = actionMap[p.nearbyTarget.actionType] || UI_TEXT_ID.BTN_ACTION_DEFAULT;
      this.btnAction.classList.add('has-target');
    } else {
      this.btnAction.textContent = UI_TEXT_ID.BTN_ACTION_DEFAULT;
      this.btnAction.classList.remove('has-target');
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
        const isActive =
          Math.abs(cx - gameState.player.currentChunkX) <= 1 &&
          Math.abs(cy - gameState.player.currentChunkY) <= 1;

        if (isBase) {
          ctx.fillStyle = '#1f5e42';
        } else if (isActive) {
          ctx.fillStyle = '#325238';
        } else {
          ctx.fillStyle = '#203324';
        }
        ctx.fillRect(cx * cell + 0.5, cy * cell + 0.5, cell - 1, cell - 1);
      }
    }

    // Player dot
    const worldSpan = GAME_CONFIG.WORLD_CHUNKS_X * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    const dotX = (gameState.player.x / worldSpan) * size;
    const dotY = (gameState.player.y / worldSpan) * size;

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
