import { UI_TEXT_ID } from '../data/i18n_id.js';
import { HudView } from './HudView.js';
import { TouchControls } from './TouchControls.js';

export class UIManager {
  constructor({ overlayRoot, dispatcher, eventBus, getState }) {
    this.hud = new HudView(overlayRoot, dispatcher);
    this.controls = new TouchControls({
      joystickZone: this.hud.joystickZone,
      joystickBase: this.hud.joystickBase,
      joystickKnob: this.hud.joystickKnob,
      btnDodge: this.hud.btnDodge,
      btnAction: this.hud.btnAction,
      dispatcher,
      getState,
    });

    this._unsubAction = eventBus.on('PLAYER_ACTION_TRIGGERED', (payload) => {
      if (!payload || !payload.target) return;
      const map = {
        chop: UI_TEXT_ID.TOAST_CHOP_PENDING,
        mine: UI_TEXT_ID.TOAST_MINE_PENDING,
        gather: UI_TEXT_ID.TOAST_GATHER_PENDING,
      };
      const msg = map[payload.target.actionType];
      if (msg) this.hud.showToast(msg);
    });
  }

  flushDirty(gameState) {
    if (gameState.uiFlags.hudDirty) {
      gameState.uiFlags.hudDirty = false;
      this.hud.updateHud(gameState);
    }
    if (gameState.uiFlags.minimapDirty) {
      gameState.uiFlags.minimapDirty = false;
      this.hud.updateMinimap(gameState);
    }
  }

  destroy() {
    if (this._unsubAction) this._unsubAction();
  }
}
