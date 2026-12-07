import { GAME_CONFIG } from '../config/gameConfig.js';

export class OcclusionSystem {
  constructor() {
    this._fadedSet = new Set();
  }

  update(playerState, activePropSprites, renderX = playerState.x, renderY = playerState.y) {
    const px = renderX;
    const py = renderY;
    const targetAlpha = GAME_CONFIG.OCCLUSION_FADE_ALPHA;

    for (let i = 0; i < activePropSprites.length; i += 1) {
      const sprite = activePropSprites[i];
      if (!sprite.visible) continue;
      const meta = sprite.getData('propMeta');
      if (!meta || !meta.isTallOccluder) continue;

      const halfW = meta.occluderWidth * 0.5;
      const isBehindAndInside =
        py < meta.y &&
        py >= meta.y - meta.occluderHeight &&
        px >= meta.x - halfW &&
        px <= meta.x + halfW;

      if (isBehindAndInside) {
        if (!this._fadedSet.has(sprite)) {
          this._fadedSet.add(sprite);
        }
        if (sprite.alpha > targetAlpha) {
          sprite.setAlpha(Math.max(targetAlpha, sprite.alpha - 0.12));
        }
      } else if (this._fadedSet.has(sprite)) {
        if (sprite.alpha < 1) {
          sprite.setAlpha(Math.min(1, sprite.alpha + 0.14));
        }
        if (sprite.alpha >= 0.99) {
          sprite.setAlpha(1);
          this._fadedSet.delete(sprite);
        }
      }
    }
  }
}
