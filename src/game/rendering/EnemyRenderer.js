import { ObjectPool } from './ObjectPool.js';

export class EnemyRenderer {
  constructor(scene) {
    this.scene = scene;
    this._activeViews = new Map(); // enemyId -> { sprite, shadow, hpBg, hpFill, telegraphImg }

    this._spritePool = new ObjectPool(
      () => {
        const img = this.scene.add.image(0, 0, 'atlas_actors', 'enemy_wolf');
        img.setOrigin(0.5, 0.85);
        return img;
      },
      (img) => {
        img.setVisible(false);
        img.clearTint();
        img.setAlpha(1);
        img.setFlipX(false);
      },
      16
    );

    this._shadowPool = new ObjectPool(
      () => this.scene.add.image(0, 0, 'atlas_actors', 'shadow_blob'),
      (img) => {
        img.setVisible(false);
      },
      16
    );

    this._barPool = new ObjectPool(
      () => {
        const bg = this.scene.add.rectangle(0, 0, 36, 5, 0x111827, 0.85);
        const fill = this.scene.add.rectangle(0, 0, 34, 3, 0xef4444, 1);
        bg.setOrigin(0.5, 0.5);
        fill.setOrigin(0, 0.5);
        return { bg, fill };
      },
      (bar) => {
        bar.bg.setVisible(false);
        bar.fill.setVisible(false);
      },
      16
    );

    this._telegraphPool = new ObjectPool(
      () => {
        const img = this.scene.add.image(0, 0, 'atlas_world', 'fx_telegraph_ring');
        img.setOrigin(0.5, 0.5);
        return img;
      },
      (img) => {
        img.setVisible(false);
        img.setAlpha(1);
        img.setScale(1);
      },
      12
    );

    this._chargeLinePool = new ObjectPool(
      () => {
        const rect = this.scene.add.rectangle(0, 0, 120, 14, 0xef4444, 0.34);
        rect.setOrigin(0, 0.5);
        rect.setStrokeStyle(1.5, 0xfca5a5, 0.85);
        return rect;
      },
      (rect) => {
        rect.setVisible(false);
        rect.setAlpha(0.34);
      },
      8
    );

    this._lockRing = this.scene.add.image(0, 0, 'atlas_world', 'fx_target_ring');
    this._lockRing.setOrigin(0.5, 0.5);
    this._lockRing.setTint(0xef4444);
    this._lockRing.setVisible(false);
    this._lockRingPulse = 0;
    this._lockRingPos = null;
  }

  sync(activeEnemiesMap, deltaMs, lockedTargetEnemyId = null) {
    // 1. Release views for enemies that disappeared
    for (const [enemyId, view] of this._activeViews.entries()) {
      if (!activeEnemiesMap.has(enemyId)) {
        this._spritePool.release(view.sprite);
        this._shadowPool.release(view.shadow);
        if (view.bar) this._barPool.release(view.bar);
        if (view.telegraph) this._telegraphPool.release(view.telegraph);
        if (view.chargeLine) this._chargeLinePool.release(view.chargeLine);
        this._activeViews.delete(enemyId);
      }
    }

    // 2. Sync active enemies
    for (const enemy of activeEnemiesMap.values()) {
      let view = this._activeViews.get(enemy.id);
      if (!view) {
        const sprite = this._spritePool.acquire();
        sprite.setFrame(enemy.spriteKey || 'enemy_wolf');
        sprite.setVisible(true);

        const shadow = this._shadowPool.acquire();
        shadow.setVisible(true);

        view = {
          sprite,
          shadow,
          bar: null,
          telegraph: null,
          chargeLine: null,
          bobPhase: 0,
          lastTintState: 0,
          worldX: enemy.x,
          worldY: enemy.y,
        };
        this._activeViews.set(enemy.id, view);
      }

      if (view.sprite.frame.name !== enemy.spriteKey) {
        view.sprite.setFrame(enemy.spriteKey);
      }

      const isMoving =
        enemy.aiState === 'CHASE' ||
        enemy.aiState === 'PATROL' ||
        enemy.aiState === 'RETURN' ||
        enemy.aiState === 'CHARGE';
      view.bobPhase = isMoving ? view.bobPhase + deltaMs * 0.013 : 0;
      const bobY = isMoving ? -Math.abs(Math.sin(view.bobPhase)) * 3 : 0;

      const faceLeft = enemy.facing === 'w' || enemy.facing === 'nw' || enemy.facing === 'sw';
      view.sprite.setFlipX(faceLeft);
      view.sprite.setPosition(enemy.x, enemy.y + bobY);
      view.sprite.setDepth(enemy.y);
      view.worldX = enemy.x;
      view.worldY = enemy.y;

      view.shadow.setPosition(enemy.x, enemy.y + 1);
      view.shadow.setDepth(enemy.y - 1);

      const nextTintState = enemy.hitFlashMs > 0 ? 1 : enemy.bleedTicksLeft > 0 ? 2 : 0;
      if (view.lastTintState !== nextTintState) {
        view.lastTintState = nextTintState;
        if (nextTintState === 1) {
          view.sprite.setTint(0xfca5a5);
        } else if (nextTintState === 2) {
          view.sprite.setTint(0xfef08a);
        } else {
          view.sprite.clearTint();
        }
      }

      // Show HP bar only when damaged
      if (enemy.hp < enemy.maxHp) {
        if (!view.bar) {
          view.bar = this._barPool.acquire();
        }
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
        view.bar.bg.setPosition(enemy.x, enemy.y - 46);
        view.bar.bg.setDepth(enemy.y + 40);
        view.bar.bg.setVisible(true);

        view.bar.fill.setPosition(enemy.x - 17, enemy.y - 46);
        view.bar.fill.width = Math.max(1, Math.round(34 * ratio));
        view.bar.fill.setDepth(enemy.y + 41);
        view.bar.fill.setVisible(true);
      } else if (view.bar) {
        this._barPool.release(view.bar);
        view.bar = null;
      }

      // Show red telegraph circle or charge line while enemy is winding up attack
      if (enemy.aiState === 'TELEGRAPH') {
        const progress =
          1 - Math.max(0, Math.min(1, enemy.telegraphTimerMs / (enemy.telegraphTotalMs || 600)));

        if (enemy.attackBehavior === 'charge') {
          if (view.telegraph) {
            this._telegraphPool.release(view.telegraph);
            view.telegraph = null;
          }
          if (!view.chargeLine) {
            view.chargeLine = this._chargeLinePool.acquire();
          }
          const sx = typeof enemy.telegraphStartX === 'number' ? enemy.telegraphStartX : enemy.x;
          const sy = typeof enemy.telegraphStartY === 'number' ? enemy.telegraphStartY : enemy.y;
          const dx = enemy.telegraphX - sx;
          const dy = enemy.telegraphY - sy;
          const len = Math.max(32, Math.hypot(dx, dy));
          view.chargeLine.setPosition(sx, sy);
          view.chargeLine.setSize(len, 14);
          view.chargeLine.setRotation(Math.atan2(dy, dx));
          view.chargeLine.setAlpha(0.26 + progress * 0.44);
          view.chargeLine.setDepth(1.5);
          view.chargeLine.setVisible(true);
        } else {
          if (view.chargeLine) {
            this._chargeLinePool.release(view.chargeLine);
            view.chargeLine = null;
          }
          if (!view.telegraph) {
            view.telegraph = this._telegraphPool.acquire();
          }
          const scale = 0.72 + progress * 0.34;
          view.telegraph.setPosition(enemy.telegraphX, enemy.telegraphY);
          view.telegraph.setScale(scale);
          view.telegraph.setAlpha(0.55 + progress * 0.4);
          view.telegraph.setDepth(1.5);
          view.telegraph.setVisible(true);
        }
      } else {
        if (view.telegraph) {
          this._telegraphPool.release(view.telegraph);
          view.telegraph = null;
        }
        if (view.chargeLine) {
          this._chargeLinePool.release(view.chargeLine);
          view.chargeLine = null;
        }
      }
    }

    const lockedEnemy =
      lockedTargetEnemyId && activeEnemiesMap.get(lockedTargetEnemyId);
    if (lockedEnemy && lockedEnemy.hp > 0) {
      this._lockRingPulse += deltaMs * 0.008;
      const pulseScale = 0.88 + Math.sin(this._lockRingPulse) * 0.08;
      this._lockRing.setPosition(lockedEnemy.x, lockedEnemy.y + 1);
      this._lockRing.setScale(pulseScale);
      this._lockRing.setAlpha(0.92);
      this._lockRing.setDepth(lockedEnemy.y - 0.5);
      this._lockRing.setVisible(true);
      this._lockRingPos = { x: lockedEnemy.x, y: lockedEnemy.y };
    } else {
      this._lockRing.setVisible(false);
      this._lockRingPos = null;
      this._lockRingPulse = 0;
    }
  }

  cullToCamera(camera) {
    const viewRect = camera.worldView;
    const pad = 128;
    const left = viewRect.x - pad;
    const right = viewRect.right + pad;
    const top = viewRect.y - pad;
    const bottom = viewRect.bottom + pad;

    for (const view of this._activeViews.values()) {
      const inView =
        view.worldX >= left &&
        view.worldX <= right &&
        view.worldY >= top &&
        view.worldY <= bottom;
      view.sprite.setVisible(inView);
      view.shadow.setVisible(inView);
      if (view.bar) {
        view.bar.bg.setVisible(inView);
        view.bar.fill.setVisible(inView);
      }
      if (view.telegraph) {
        view.telegraph.setVisible(inView);
      }
      if (view.chargeLine) {
        view.chargeLine.setVisible(inView);
      }
    }

    if (this._lockRingPos) {
      const ringInView =
        this._lockRingPos.x >= left &&
        this._lockRingPos.x <= right &&
        this._lockRingPos.y >= top &&
        this._lockRingPos.y <= bottom;
      this._lockRing.setVisible(ringInView);
    } else {
      this._lockRing.setVisible(false);
    }
  }
}
