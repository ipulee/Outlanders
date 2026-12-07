export function bindSafeBackdropClose(backdropEl, getOpenedAtMs, onClose, graceMs = 250) {
  let pointerDownOnBackdrop = false;
  let pointerDownId = null;
  let lastPointerUpAt = 0;

  backdropEl.addEventListener('pointerdown', (e) => {
    if (e.target === backdropEl) {
      pointerDownOnBackdrop = true;
      pointerDownId = e.pointerId ?? null;
    } else {
      pointerDownOnBackdrop = false;
      pointerDownId = null;
    }
  });

  backdropEl.addEventListener('pointercancel', () => {
    pointerDownOnBackdrop = false;
    pointerDownId = null;
  });

  backdropEl.addEventListener('pointerup', (e) => {
    const now = Date.now();
    lastPointerUpAt = now;
    const samePointer = pointerDownId === null || e.pointerId === pointerDownId;
    const shouldClose =
      pointerDownOnBackdrop &&
      samePointer &&
      e.target === backdropEl &&
      now - getOpenedAtMs() >= graceMs;

    pointerDownOnBackdrop = false;
    pointerDownId = null;

    if (shouldClose) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  });

  backdropEl.addEventListener('click', (e) => {
    if (e.target !== backdropEl) return;
    const now = Date.now();
    if (now - lastPointerUpAt < 400) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (now - getOpenedAtMs() >= graceMs) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  });
}
