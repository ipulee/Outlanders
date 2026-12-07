export class TouchControls {
  constructor({
    joystickZone,
    joystickBase,
    joystickKnob,
    btnDodge,
    btnAction,
    secondaryActionsEl,
    floatingMenuEl,
    btnQuick1,
    btnQuick2,
    dispatcher,
    getState,
    onToggleInventory,
    onToggleCrafting,
    onToggleEquipment,
    onToggleBuildMode,
  }) {
    this.joystickZone = joystickZone;
    this.joystickBase = joystickBase;
    this.joystickKnob = joystickKnob;
    this.btnDodge = btnDodge;
    this.btnAction = btnAction;
    this.secondaryActionsEl = secondaryActionsEl || null;
    this.floatingMenuEl = floatingMenuEl || null;
    this.btnQuick1 = btnQuick1;
    this.btnQuick2 = btnQuick2;
    this.dispatcher = dispatcher;
    this.getState = getState;
    this.onToggleInventory = onToggleInventory;
    this.onToggleCrafting = onToggleCrafting;
    this.onToggleEquipment = onToggleEquipment;
    this.onToggleBuildMode = onToggleBuildMode;

    this._activePointerId = null;
    this._actionPointerId = null;
    this._lastActionPointerUpAt = 0;
    this._secondaryPointerId = null;
    this._secondaryActionId = null;
    this._lastSecondaryPointerUpAt = 0;
    this._floatingPointerId = null;
    this._floatingActionId = null;
    this._lastFloatingPointerUpAt = 0;
    this._originX = 0;
    this._originY = 0;
    this._maxRadius = 40;

    this._keys = {
      up: false,
      down: false,
      left: false,
      right: false,
    };

    this._bindEvents();
  }

  _bindEvents() {
    this.joystickZone.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    window.addEventListener('pointermove', (e) => this._onPointerMove(e));
    window.addEventListener('pointerup', (e) => this._onPointerUp(e));
    window.addEventListener('pointercancel', (e) => this._onPointerUp(e));

    this.btnDodge.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.dispatcher.dispatch('TRIGGER_DODGE');
    });
    this.btnDodge.addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    this.btnDodge.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    this.btnAction.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._actionPointerId = e.pointerId ?? 'mouse';
    });
    this.btnAction.addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const pid = e.pointerId ?? 'mouse';
      if (this._actionPointerId === null || this._actionPointerId === pid) {
        this._actionPointerId = null;
        this._lastActionPointerUpAt = Date.now();
        this.dispatcher.dispatch('TRIGGER_ACTION');
      }
    });
    this.btnAction.addEventListener('pointercancel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._actionPointerId = null;
    });
    this.btnAction.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() - this._lastActionPointerUpAt > 400) {
        this.dispatcher.dispatch('TRIGGER_ACTION');
      }
    });

    if (this.secondaryActionsEl) {
      this.secondaryActionsEl.addEventListener('pointerdown', (e) => {
        const btn = e.target?.closest?.('.btn-secondary-action');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        this._secondaryPointerId = e.pointerId ?? 'mouse';
        this._secondaryActionId = btn.dataset?.actionId || null;
      });
      this.secondaryActionsEl.addEventListener('pointerup', (e) => {
        const btn = e.target?.closest?.('.btn-secondary-action');
        const actId = btn?.dataset?.actionId || this._secondaryActionId;
        if (!actId) return;
        e.preventDefault();
        e.stopPropagation();
        const pid = e.pointerId ?? 'mouse';
        if (this._secondaryPointerId === null || this._secondaryPointerId === pid) {
          this._secondaryPointerId = null;
          this._secondaryActionId = null;
          this._lastSecondaryPointerUpAt = Date.now();
          this.dispatcher.dispatch('TRIGGER_ACTION', { actionId: actId });
        }
      });
      this.secondaryActionsEl.addEventListener('pointercancel', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._secondaryPointerId = null;
        this._secondaryActionId = null;
      });
      this.secondaryActionsEl.addEventListener('click', (e) => {
        const btn = e.target?.closest?.('.btn-secondary-action');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const actId = btn.dataset?.actionId;
        if (actId && Date.now() - this._lastSecondaryPointerUpAt > 400) {
          this.dispatcher.dispatch('TRIGGER_ACTION', { actionId: actId });
        }
      });
    }

    if (this.floatingMenuEl) {
      this.floatingMenuEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const btn = e.target?.closest?.('.floating-menu-btn');
        if (!btn) return;
        this._floatingPointerId = e.pointerId ?? 'mouse';
        this._floatingActionId = btn.dataset?.actionId || null;
      });
      this.floatingMenuEl.addEventListener('pointerup', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const btn = e.target?.closest?.('.floating-menu-btn');
        const actId = btn?.dataset?.actionId || this._floatingActionId;
        if (!actId) {
          this._floatingPointerId = null;
          this._floatingActionId = null;
          return;
        }
        const pid = e.pointerId ?? 'mouse';
        if (this._floatingPointerId === null || this._floatingPointerId === pid) {
          this._floatingPointerId = null;
          this._floatingActionId = null;
          this._lastFloatingPointerUpAt = Date.now();
          this.dispatcher.dispatch('EXECUTE_FLOATING_ACTION', { actionId: actId });
        }
      });
      this.floatingMenuEl.addEventListener('pointercancel', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this._floatingPointerId = null;
        this._floatingActionId = null;
      });
      this.floatingMenuEl.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const btn = e.target?.closest?.('.floating-menu-btn');
        const actId = btn?.dataset?.actionId;
        if (actId && Date.now() - this._lastFloatingPointerUpAt > 400) {
          this.dispatcher.dispatch('EXECUTE_FLOATING_ACTION', { actionId: actId });
        }
      });
    }

    if (this.btnQuick1) {
      this.btnQuick1.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dispatcher.dispatch('USE_QUICK_CONSUMABLE', { slotIndex: 0 });
      });
      this.btnQuick1.addEventListener('pointerup', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      this.btnQuick1.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    }
    if (this.btnQuick2) {
      this.btnQuick2.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.dispatcher.dispatch('USE_QUICK_CONSUMABLE', { slotIndex: 1 });
      });
      this.btnQuick2.addEventListener('pointerup', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      this.btnQuick2.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    }

    window.addEventListener('keydown', (e) => this._onKeyChange(e, true));
    window.addEventListener('keyup', (e) => this._onKeyChange(e, false));
    window.addEventListener('blur', () => this._resetAllInputs());
  }

  _onPointerDown(e) {
    if (this._activePointerId !== null) return;
    e.preventDefault();
    this._activePointerId = e.pointerId;

    const mode = this.getState().settings.joystickMode;
    const zoneRect = this.joystickZone.getBoundingClientRect();

    if (mode === 'dynamic') {
      const localX = Math.max(48, Math.min(zoneRect.width - 48, e.clientX - zoneRect.left));
      const localY = Math.max(48, Math.min(zoneRect.height - 48, e.clientY - zoneRect.top));
      this.joystickBase.style.left = `${localX - 56}px`;
      this.joystickBase.style.bottom = `${zoneRect.height - localY - 56}px`;
      this._originX = zoneRect.left + localX;
      this._originY = zoneRect.top + localY;
    } else {
      const baseRect = this.joystickBase.getBoundingClientRect();
      this._originX = baseRect.left + baseRect.width * 0.5;
      this._originY = baseRect.top + baseRect.height * 0.5;
    }

    this._updateJoystickFromPointer(e.clientX, e.clientY);
  }

  _onPointerMove(e) {
    if (e.pointerId !== this._activePointerId) return;
    this._updateJoystickFromPointer(e.clientX, e.clientY);
  }

  _onPointerUp(e) {
    if (e.pointerId !== this._activePointerId) return;
    this._activePointerId = null;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this._resetBasePositionIfFixed();
    this.dispatcher.dispatch('SET_MOVE_INPUT', { moveX: 0, moveY: 0 });
  }

  _resetBasePositionIfFixed() {
    if (this.getState().settings.joystickMode === 'fixed') {
      this.joystickBase.style.left = '18px';
      this.joystickBase.style.bottom = '18px';
    }
  }

  _updateJoystickFromPointer(clientX, clientY) {
    let dx = clientX - this._originX;
    let dy = clientY - this._originY;
    const dist = Math.hypot(dx, dy);

    if (dist > this._maxRadius) {
      const ratio = this._maxRadius / dist;
      dx *= ratio;
      dy *= ratio;
    }

    this.joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const normX = dx / this._maxRadius;
    const normY = dy / this._maxRadius;
    const deadzone = 0.14;
    if (Math.hypot(normX, normY) < deadzone) {
      this.dispatcher.dispatch('SET_MOVE_INPUT', { moveX: 0, moveY: 0 });
    } else {
      this.dispatcher.dispatch('SET_MOVE_INPUT', { moveX: normX, moveY: normY });
    }
  }

  _onKeyChange(e, isDown) {
    const code = e.code;
    let changed = false;

    if (code === 'KeyW' || code === 'ArrowUp') {
      this._keys.up = isDown;
      changed = true;
    } else if (code === 'KeyS' || code === 'ArrowDown') {
      this._keys.down = isDown;
      changed = true;
    } else if (code === 'KeyA' || code === 'ArrowLeft') {
      this._keys.left = isDown;
      changed = true;
    } else if (code === 'KeyD' || code === 'ArrowRight') {
      this._keys.right = isDown;
      changed = true;
    } else if (isDown && code === 'Space') {
      e.preventDefault();
      this.dispatcher.dispatch('TRIGGER_ACTION');
    } else if (isDown && (code === 'ShiftLeft' || code === 'ShiftRight')) {
      this.dispatcher.dispatch('TRIGGER_DODGE');
    } else if (isDown && (code === 'KeyI' || code === 'Tab')) {
      e.preventDefault();
      if (this.onToggleInventory) this.onToggleInventory();
    } else if (isDown && code === 'KeyC') {
      e.preventDefault();
      if (this.onToggleCrafting) this.onToggleCrafting();
    } else if (isDown && code === 'KeyP') {
      e.preventDefault();
      if (this.onToggleEquipment) this.onToggleEquipment();
    } else if (isDown && code === 'KeyB') {
      e.preventDefault();
      if (this.onToggleBuildMode) this.onToggleBuildMode();
    } else if (isDown && code === 'Escape') {
      if (this.getState()?.base?.buildMode?.active && this.onToggleBuildMode) {
        this.onToggleBuildMode(false);
      }
    } else if (isDown && code === 'Digit1') {
      this.dispatcher.dispatch('USE_QUICK_CONSUMABLE', { slotIndex: 0 });
    } else if (isDown && code === 'Digit2') {
      this.dispatcher.dispatch('USE_QUICK_CONSUMABLE', { slotIndex: 1 });
    }

    if (changed && this._activePointerId === null) {
      const mx = (this._keys.right ? 1 : 0) - (this._keys.left ? 1 : 0);
      const my = (this._keys.down ? 1 : 0) - (this._keys.up ? 1 : 0);
      this.dispatcher.dispatch('SET_MOVE_INPUT', { moveX: mx, moveY: my });
    }
  }

  _resetAllInputs() {
    this._activePointerId = null;
    this._actionPointerId = null;
    this._keys.up = false;
    this._keys.down = false;
    this._keys.left = false;
    this._keys.right = false;
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    this.dispatcher.dispatch('SET_MOVE_INPUT', { moveX: 0, moveY: 0 });
  }
}
