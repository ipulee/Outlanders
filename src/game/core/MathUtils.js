export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function round2(value) {
  return Math.round(value * 100) / 100;
}

export function distanceSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function hash2D(seed, x, y) {
  let h = (seed ^ (x * 374761393) ^ (y * 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createSeededRng(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function resolveFacing8(dx, dy, fallback = 's') {
  if (dx === 0 && dy === 0) return fallback;
  const angle = Math.atan2(dy, dx);
  const octant = Math.round((angle / (Math.PI / 4))) & 7;
  // octant 0 = +X (e), 1 = +X+Y (se), 2 = +Y (s), ...
  const dirs = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
  return dirs[octant] || fallback;
}
