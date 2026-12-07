import { GAME_CONFIG } from '../config/gameConfig.js';

export class SimulationClock {
  constructor(stepMs = GAME_CONFIG.FIXED_STEP_MS, maxDeltaMs = GAME_CONFIG.MAX_FRAME_DELTA_MS) {
    this.stepMs = stepMs;
    this.maxDeltaMs = maxDeltaMs;
    this._accumulatorMs = 0;
    this.elapsedMs = 0;
  }

  advance(rawDeltaMs, onStep) {
    const clampedDelta = rawDeltaMs > this.maxDeltaMs ? this.maxDeltaMs : rawDeltaMs;
    this._accumulatorMs += clampedDelta;

    let steps = 0;
    while (this._accumulatorMs >= this.stepMs) {
      this._accumulatorMs -= this.stepMs;
      this.elapsedMs += this.stepMs;
      onStep(this.stepMs / 1000, this.elapsedMs);
      steps += 1;
      if (steps >= 4) {
        this._accumulatorMs = 0;
        break;
      }
    }
    return steps;
  }

  getAlpha() {
    if (this.stepMs <= 0) return 1;
    const alpha = this._accumulatorMs / this.stepMs;
    return alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
  }

  reset() {
    this._accumulatorMs = 0;
  }
}
