import { ObjectPool } from './ObjectPool.js';

export class FeedbackFXRenderer {
  constructor(scene) {
    this.scene = scene;
    this._activeTexts = [];
    this._activeChips = [];
    this._activeProjectiles = [];

    this._textPool = new ObjectPool(
      () => {
        const txt = this.scene.add.text(0, 0, '', {
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#fef3c7',
          stroke: '#111827',
          strokeThickness: 3,
        });
        txt.setOrigin(0.5, 1);
        return txt;
      },
      (txt) => {
        txt.setVisible(false);
        txt.setAlpha(1);
      },
      24
    );

    this._chipPool = new ObjectPool(
      () => this.scene.add.image(0, 0, 'atlas_world', 'fx_chip_wood'),
      (img) => {
        img.setVisible(false);
        img.setAlpha(1);
        img.setScale(1);
      },
      32
    );

    this._projectilePool = new ObjectPool(
      () => {
        const bolt = this.scene.add.rectangle(0, 0, 22, 3.5, 0xfef3c7, 0.95);
        bolt.setOrigin(0.5, 0.5);
        return bolt;
      },
      (bolt) => {
        bolt.setVisible(false);
        bolt.setAlpha(1);
      },
      8
    );
  }

  spawnFloatingText(x, y, text, color = '#fef3c7') {
    const obj = this._textPool.acquire();
    obj.setText(text);
    obj.setColor(color);
    obj.setPosition(x, y);
    obj.setDepth(y + 120);
    obj.setAlpha(1);
    obj.setVisible(true);
    this._activeTexts.push({ obj, lifeMs: 750, maxLifeMs: 750 });
  }

  spawnProjectileTrail(fromX, fromY, toX, toY) {
    const bolt = this._projectilePool.acquire();
    const dx = toX - fromX;
    const dy = toY - fromY;
    bolt.setRotation(Math.atan2(dy, dx));
    bolt.setPosition(fromX, fromY - 22);
    bolt.setDepth(Math.max(fromY, toY) + 110);
    bolt.setAlpha(1);
    bolt.setVisible(true);
    this._activeProjectiles.push({
      bolt,
      fromX,
      fromY: fromY - 22,
      toX,
      toY: toY - 20,
      lifeMs: 140,
      maxLifeMs: 140,
    });
  }

  spawnHitParticles(x, y, actionType) {
    const frame =
      actionType === 'mine'
        ? 'fx_chip_stone'
        : actionType === 'gather'
        ? 'fx_chip_leaf'
        : 'fx_chip_wood';

    const count = 4;
    for (let i = 0; i < count; i += 1) {
      const img = this._chipPool.acquire();
      img.setTexture('atlas_world', frame);
      img.setPosition(x, y - 16);
      img.setDepth(y + 100);
      img.setVisible(true);

      const angle = (Math.PI * 2 * i) / count + 0.35;
      const speed = 55 + (i % 2) * 28;
      this._activeChips.push({
        img,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        lifeMs: 360,
        maxLifeMs: 360,
      });
    }
  }

  update(deltaMs) {
    const dt = deltaMs / 1000;

    for (let i = this._activeTexts.length - 1; i >= 0; i -= 1) {
      const item = this._activeTexts[i];
      item.lifeMs -= deltaMs;
      if (item.lifeMs <= 0) {
        this._textPool.release(item.obj);
        this._activeTexts.splice(i, 1);
      } else {
        item.obj.y -= 28 * dt;
        item.obj.setAlpha(Math.min(1, item.lifeMs / (item.maxLifeMs * 0.5)));
      }
    }

    for (let i = this._activeChips.length - 1; i >= 0; i -= 1) {
      const item = this._activeChips[i];
      item.lifeMs -= deltaMs;
      if (item.lifeMs <= 0) {
        this._chipPool.release(item.img);
        this._activeChips.splice(i, 1);
      } else {
        item.vy += 190 * dt;
        item.img.x += item.vx * dt;
        item.img.y += item.vy * dt;
        item.img.setAlpha(item.lifeMs / item.maxLifeMs);
      }
    }

    for (let i = this._activeProjectiles.length - 1; i >= 0; i -= 1) {
      const item = this._activeProjectiles[i];
      item.lifeMs -= deltaMs;
      if (item.lifeMs <= 0) {
        this._projectilePool.release(item.bolt);
        this._activeProjectiles.splice(i, 1);
      } else {
        const progress = 1 - item.lifeMs / item.maxLifeMs;
        item.bolt.x = item.fromX + (item.toX - item.fromX) * progress;
        item.bolt.y = item.fromY + (item.toY - item.fromY) * progress;
        item.bolt.setAlpha(Math.min(1, item.lifeMs / (item.maxLifeMs * 0.4)));
      }
    }
  }
}
