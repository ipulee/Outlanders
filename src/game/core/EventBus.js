export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(eventName, handler) {
    let list = this._listeners.get(eventName);
    if (!list) {
      list = [];
      this._listeners.set(eventName, list);
    }
    list.push(handler);
    return () => this.off(eventName, handler);
  }

  off(eventName, handler) {
    const list = this._listeners.get(eventName);
    if (!list) return;
    const idx = list.indexOf(handler);
    if (idx !== -1) {
      list.splice(idx, 1);
    }
  }

  emit(eventName, payload) {
    const list = this._listeners.get(eventName);
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i += 1) {
      list[i](payload);
    }
  }

  clear() {
    this._listeners.clear();
  }
}
