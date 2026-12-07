export class ObjectPool {
  constructor(factoryFn, resetFn, initialSize = 0) {
    this._factory = factoryFn;
    this._reset = resetFn;
    this._free = [];
    this._active = new Set();

    for (let i = 0; i < initialSize; i += 1) {
      const item = this._factory();
      this._reset(item);
      this._free.push(item);
    }
  }

  acquire(...args) {
    const item = this._free.length > 0 ? this._free.pop() : this._factory();
    this._active.add(item);
    return item;
  }

  release(item) {
    if (!this._active.has(item)) return;
    this._active.delete(item);
    this._reset(item);
    this._free.push(item);
  }

  releaseAll() {
    for (const item of this._active) {
      this._reset(item);
      this._free.push(item);
    }
    this._active.clear();
  }

  get activeCount() {
    return this._active.size;
  }

  get freeCount() {
    return this._free.length;
  }
}
