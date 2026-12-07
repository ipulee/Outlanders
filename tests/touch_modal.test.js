import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandDispatcher } from '../src/game/core/CommandDispatcher.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { TouchControls } from '../src/game/ui/TouchControls.js';
import { bindSafeBackdropClose } from '../src/game/ui/modalUtils.js';

function createEventTarget() {
  const listeners = new Map();
  return {
    style: {},
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    emit(type, event) {
      const list = listeners.get(type) || [];
      for (const fn of list) fn(event);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 100, height: 100 };
    },
  };
}

test('TouchControls dispatches TRIGGER_ACTION on pointerup with preventDefault and stopPropagation', () => {
  const prevWindow = globalThis.window;
  const winTarget = createEventTarget();
  globalThis.window = winTarget;

  try {
    const state = createInitialGameState();
    const dispatcher = new CommandDispatcher(new EventBus());
    let actionCount = 0;
    dispatcher.register('TRIGGER_ACTION', () => {
      actionCount += 1;
      return { ok: true };
    });

    const btnAction = createEventTarget();
    const controls = new TouchControls({
      joystickZone: createEventTarget(),
      joystickBase: createEventTarget(),
      joystickKnob: createEventTarget(),
      btnDodge: createEventTarget(),
      btnAction,
      btnQuick1: createEventTarget(),
      btnQuick2: createEventTarget(),
      dispatcher,
      getState: () => state,
    });
    assert.ok(controls);

    let downPrevented = false;
    let downStopped = false;
    btnAction.emit('pointerdown', {
      pointerId: 1,
      preventDefault() {
        downPrevented = true;
      },
      stopPropagation() {
        downStopped = true;
      },
    });
    assert.equal(downPrevented, true);
    assert.equal(downStopped, true);
    // Must not open modal on pointerdown
    assert.equal(actionCount, 0);

    let upPrevented = false;
    let upStopped = false;
    btnAction.emit('pointerup', {
      pointerId: 1,
      preventDefault() {
        upPrevented = true;
      },
      stopPropagation() {
        upStopped = true;
      },
    });
    assert.equal(upPrevented, true);
    assert.equal(upStopped, true);
    assert.equal(actionCount, 1);

    // Trailing click from the same tap must NOT double-trigger TRIGGER_ACTION
    let clickPrevented = false;
    let clickStopped = false;
    btnAction.emit('click', {
      preventDefault() {
        clickPrevented = true;
      },
      stopPropagation() {
        clickStopped = true;
      },
    });
    assert.equal(clickPrevented, true);
    assert.equal(clickStopped, true);
    assert.equal(actionCount, 1);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('bindSafeBackdropClose prevents immediate close from stray pointerup/click and enforces 250ms grace period', () => {
  const backdrop = createEventTarget();
  const modalCard = createEventTarget();
  let openedAtMs = Date.now();
  let closeCalls = 0;

  bindSafeBackdropClose(
    backdrop,
    () => openedAtMs,
    () => {
      closeCalls += 1;
    },
    250
  );

  // 1. Stray pointerup + click on backdrop without pointerdown on backdrop (e.g. button tap bleed-through)
  backdrop.emit('pointerup', {
    target: backdrop,
    pointerId: 1,
    preventDefault() {},
    stopPropagation() {},
  });
  backdrop.emit('click', {
    target: backdrop,
    detail: 1,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(closeCalls, 0);

  // 2. Both pointerdown & pointerup on backdrop, but within 250ms grace period
  backdrop.emit('pointerdown', { target: backdrop, pointerId: 1 });
  backdrop.emit('pointerup', {
    target: backdrop,
    pointerId: 1,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(closeCalls, 0);

  // 3. Past grace period, pointerdown inside modal card and pointerup on backdrop must NOT close
  openedAtMs = Date.now() - 400;
  backdrop.emit('pointerdown', { target: modalCard, pointerId: 2 });
  backdrop.emit('pointerup', {
    target: backdrop,
    pointerId: 2,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(closeCalls, 0);

  // 4. Past grace period, both pointerdown & pointerup on backdrop closes cleanly
  backdrop.emit('pointerdown', { target: backdrop, pointerId: 3 });
  backdrop.emit('pointerup', {
    target: backdrop,
    pointerId: 3,
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(closeCalls, 1);
});
