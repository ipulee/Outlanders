export class SpatialGrid {
  constructor(cellSize = 128) {
    this.cellSize = cellSize;
    this._cells = new Map();
    this._itemCells = new Map();
    this._seenStamp = 0;
    this._seenMap = new Map();
  }

  _cellKey(cx, cy) {
    return `${cx},${cy}`;
  }

  insert(item) {
    const r = item.radius || 0;
    const minCx = Math.floor((item.x - r) / this.cellSize);
    const maxCx = Math.floor((item.x + r) / this.cellSize);
    const minCy = Math.floor((item.y - r) / this.cellSize);
    const maxCy = Math.floor((item.y + r) / this.cellSize);

    const keys = [];
    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const key = this._cellKey(cx, cy);
        let bucket = this._cells.get(key);
        if (!bucket) {
          bucket = [];
          this._cells.set(key, bucket);
        }
        bucket.push(item);
        keys.push(key);
      }
    }
    this._itemCells.set(item.id, keys);
  }

  remove(itemId) {
    const keys = this._itemCells.get(itemId);
    if (!keys) return;
    for (let i = 0; i < keys.length; i += 1) {
      const bucket = this._cells.get(keys[i]);
      if (!bucket) continue;
      for (let j = bucket.length - 1; j >= 0; j -= 1) {
        if (bucket[j].id === itemId) {
          bucket.splice(j, 1);
          break;
        }
      }
      if (bucket.length === 0) {
        this._cells.delete(keys[i]);
      }
    }
    this._itemCells.delete(itemId);
  }

  queryRadius(x, y, radius, outArray) {
    outArray.length = 0;
    this._seenStamp += 1;
    const stamp = this._seenStamp;

    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);
    const rSq = radius * radius;

    for (let cy = minCy; cy <= maxCy; cy += 1) {
      for (let cx = minCx; cx <= maxCx; cx += 1) {
        const bucket = this._cells.get(this._cellKey(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const item = bucket[i];
          if (this._seenMap.get(item.id) === stamp) continue;
          this._seenMap.set(item.id, stamp);

          const dx = item.x - x;
          const dy = item.y - y;
          const combined = radius + (item.radius || 0);
          if (dx * dx + dy * dy <= combined * combined || dx * dx + dy * dy <= rSq) {
            outArray.push(item);
          }
        }
      }
    }
    return outArray;
  }

  clear() {
    this._cells.clear();
    this._itemCells.clear();
    this._seenMap.clear();
  }
}
