import { GAME_CONFIG } from '../config/gameConfig.js';
import { createMaterialInstance } from '../core/AttributeUtils.js';
import { clamp, createSeededRng, distanceSq, hash2D } from '../core/MathUtils.js';
import { getEnemyDef } from '../data/entities.js';
import { getTraitById } from '../data/traits.js';

export function calculateMitigatedDamage(rawDamage, defense = 0) {
  const safeRaw = Math.max(0, rawDamage || 0);
  if (safeRaw <= 0) return 0;
  const safeDef = Math.max(0, defense || 0);
  const mitigation = safeDef / (safeDef + 100);
  return Math.max(1, Math.round(safeRaw * (1 - mitigation)));
}

const FACING_VECTORS = Object.freeze({
  e: { x: 1, y: 0 },
  se: { x: 0.7071, y: 0.7071 },
  s: { x: 0, y: 1 },
  sw: { x: -0.7071, y: 0.7071 },
  w: { x: -1, y: 0 },
  nw: { x: -0.7071, y: -0.7071 },
  n: { x: 0, y: -1 },
  ne: { x: 0.7071, y: -0.7071 },
});

export class CombatSystem {
  constructor({
    gameState,
    inventorySystem,
    equipmentSystem = null,
    progressionSystem = null,
    enemyAISystem = null,
    eventBus,
  }) {
    this.state = gameState;
    this.inventory = inventorySystem;
    this.equipmentSystem = equipmentSystem;
    this.progressionSystem = progressionSystem;
    this.enemyAISystem = enemyAISystem;
    this.eventBus = eventBus;
    this._kbCheckBuffer = [];
  }

  performPlayerAttack(nowMs = Date.now(), options = {}) {
    const p = this.state.player;
    if (!options.bypassCooldown && (p.actionCooldownMs > 0 || p.state === 'DODGE')) {
      return { ok: false, reason: 'COOLDOWN' };
    }

    const stats = p.derivedStats || { attackDamage: 5, attackSpeed: 1.0, critChancePct: 2 };
    p.actionCooldownMs = Math.round(650 / Math.max(0.5, stats.attackSpeed || 1));

    const facingVec = FACING_VECTORS[p.facing] || FACING_VECTORS.s;
    const baseReach = 86;

    const weapon = this.equipmentSystem ? this.equipmentSystem.getEquippedItem('weapon') : null;
    const weaponTraits = weapon?.traits || [];
    const hasSerrated = weaponTraits.includes('trait_bergerigi');
    const serratedChance = getTraitById('trait_bergerigi')?.effectValue ?? 0.15;

    const hitEnemies = [];
    const activeEnemies = this.state.world.activeEnemies;
    if (!activeEnemies || activeEnemies.size === 0) {
      return { ok: true, hits: [] };
    }

    const rng = options.rng || Math.random;
    const maxWorld =
      (this.state.world.chunkSizePx || GAME_CONFIG.CHUNK_PIXEL_SIZE) *
      GAME_CONFIG.WORLD_CHUNKS_X;

    for (const enemy of activeEnemies.values()) {
      if (!enemy || enemy.hp <= 0) continue;

      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const maxDist = baseReach + (enemy.radius || 16);
      const dSq = dx * dx + dy * dy;
      if (dSq > maxDist * maxDist) continue;

      const dist = Math.sqrt(dSq);

      // Directional melee arc (dot >= 0.1 or close contact <= 40px)
      if (dist > 40) {
        const dot = (dx / dist) * facingVec.x + (dy / dist) * facingVec.y;
        if (dot < 0.1) continue;
      }

      const critRoll = options.forceCrit === true ? 0 : rng() * 100;
      const isCrit = options.forceCrit === false ? false : critRoll < (stats.critChancePct || 2);
      const rawDamage = (stats.attackDamage || 5) * (isCrit ? 1.5 : 1.0);
      const damage = calculateMitigatedDamage(rawDamage, enemy.defense || 0);

      enemy.hp = Math.max(0, enemy.hp - damage);
      enemy.hitFlashMs = 150;

      // Knockback ringan dengan batas dunia dan pencegahan tembus prop/bangunan solid
      if (dist > 1) {
        const kb = 14;
        const pad = enemy.radius || 16;
        const nextX = clamp(enemy.x + (dx / dist) * kb, 0, maxWorld);
        const nextY = clamp(enemy.y + (dy / dist) * kb, 0, maxWorld);
        let blocked = false;
        const grid = this.enemyAISystem?.spatialGrid;
        if (grid) {
          grid.queryRadius(nextX, nextY, pad + 4, this._kbCheckBuffer);
          for (let k = 0; k < this._kbCheckBuffer.length; k += 1) {
            const obs = this._kbCheckBuffer[k];
            if (!obs.solid) continue;
            const minObsDist = pad + (obs.radius || 16);
            if (distanceSq(nextX, nextY, obs.x, obs.y) < minObsDist * minObsDist) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          enemy.x = nextX;
          enemy.y = nextY;
        }
      }

      // Trait Bergerigi: menerapkan efek pendarahan (bleed DoT)
      let appliedBleed = false;
      if (enemy.hp > 0 && hasSerrated) {
        const bleedRoll = options.forceBleed === true ? 0 : rng();
        if (options.forceBleed !== false && bleedRoll <= serratedChance) {
          enemy.bleedTicksLeft = 3;
          enemy.bleedAccumMs = 0;
          enemy.bleedDamage = Math.max(2, Math.round((stats.attackDamage || 5) * 0.18));
          appliedBleed = true;
        }
      }

      this.eventBus?.emit('ENEMY_HIT', {
        enemyId: enemy.id,
        x: enemy.x,
        y: enemy.y,
        damage,
        isCrit,
        isBleed: false,
        appliedBleed,
        hp: enemy.hp,
        maxHp: enemy.maxHp,
      });

      hitEnemies.push({
        enemyId: enemy.id,
        damage,
        isCrit,
        remainingHp: enemy.hp,
        killed: enemy.hp <= 0,
      });

      if (enemy.hp <= 0) {
        this._handleEnemyKilled(enemy, nowMs);
      } else if (enemy.aiState === 'PATROL' || enemy.aiState === 'RETURN') {
        enemy.aiState = 'CHASE';
      }
    }

    if (hitEnemies.length > 0 && weapon) {
      this.inventory.damageToolDurability(weapon.instanceId, 1);
      if (weapon.durability <= 0 && this.equipmentSystem) {
        this.equipmentSystem.recalculateDerivedStats();
      }
    }

    return { ok: true, hits: hitEnemies };
  }

  applyBleedDamage(enemy, damage, nowMs = Date.now()) {
    if (!enemy || enemy.hp <= 0) return;
    const dmg = Math.max(1, Math.round(damage));
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.hitFlashMs = 100;

    this.eventBus?.emit('ENEMY_HIT', {
      enemyId: enemy.id,
      x: enemy.x,
      y: enemy.y,
      damage: dmg,
      isCrit: false,
      isBleed: true,
      hp: enemy.hp,
      maxHp: enemy.maxHp,
    });

    if (enemy.hp <= 0) {
      this._handleEnemyKilled(enemy, nowMs);
    }
  }

  applyDamageToPlayer(rawDamage, nowMs = Date.now(), sourceEnemy = null) {
    const p = this.state.player;
    if (p.hp <= 0) return { ok: false, reason: 'ALREADY_DOWN' };

    // Dodge Roll i-frames check
    if (nowMs < (p.invulnerableUntilMs || 0)) {
      this.eventBus?.emit('PLAYER_DODGE_EVADED', {
        x: p.x,
        y: p.y,
        sourceEnemyId: sourceEnemy?.id || null,
      });
      return { ok: true, evaded: true, damage: 0 };
    }

    const defense = p.derivedStats?.defense || 0;
    const damage = calculateMitigatedDamage(rawDamage, defense);
    p.hp = Math.max(0, p.hp - damage);
    this.state.dirtyStores.player = true;
    this.state.uiFlags.hudDirty = true;

    // Kurangi daya tahan 1 keping armor acak/prioritas badan jika ada
    if (this.equipmentSystem) {
      const armorOrder = ['chest', 'head', 'feet'];
      for (let i = 0; i < armorOrder.length; i += 1) {
        const piece = this.equipmentSystem.getEquippedItem(armorOrder[i]);
        if (piece && typeof piece.durability === 'number' && piece.durability > 0) {
          this.inventory.damageToolDurability(piece.instanceId, 1);
          if (piece.durability <= 0) {
            this.equipmentSystem.recalculateDerivedStats();
          }
          break;
        }
      }
    }

    this.eventBus?.emit('PLAYER_DAMAGED', {
      x: p.x,
      y: p.y,
      damage,
      hp: p.hp,
      maxHp: p.maxHp,
      sourceEnemyId: sourceEnemy?.id || null,
    });

    let respawned = false;
    if (p.hp <= 0 && this.progressionSystem) {
      this.progressionSystem.respawnPlayerAtBase(nowMs);
      respawned = true;
    }

    return { ok: true, evaded: false, damage, hp: p.hp, respawned };
  }

  _handleEnemyKilled(enemy, nowMs) {
    const def = getEnemyDef(enemy.enemyTypeId);
    const drops = this._rollEnemyLoot(enemy, def, nowMs);
    let overflowQty = 0;
    const gained = [];

    for (let i = 0; i < drops.length; i += 1) {
      const item = drops[i];
      const res = this.inventory.addItem(item);
      overflowQty += res.overflowQty;
      if (res.addedQty > 0) {
        gained.push({
          nameId: item.nameId,
          quantity: res.addedQty,
          qualityTier: item.qualityTier,
        });
      }
    }

    this.state.world.activeEnemies.delete(enemy.id);
    if (this.state.player.nearbyEnemy?.id === enemy.id) {
      this.state.player.nearbyEnemy = null;
      this.state.uiFlags.hudDirty = true;
    }

    if (this.enemyAISystem && def) {
      this.enemyAISystem.scheduleEnemyRespawn(enemy, nowMs + def.respawnSec * 1000);
    }

    this.eventBus?.emit('ENEMY_KILLED', {
      enemyId: enemy.id,
      enemyTypeId: enemy.enemyTypeId,
      nameId: enemy.nameId,
      x: enemy.x,
      y: enemy.y,
      xpReward: def?.xpReward || 20,
      gained,
      overflowQty,
    });
  }

  _rollEnemyLoot(enemy, def, nowMs) {
    if (!def || !def.lootTable) return [];
    let idHash = 0;
    for (let i = 0; i < enemy.id.length; i += 1) {
      idHash = (idHash * 31 + enemy.id.charCodeAt(i)) | 0;
    }
    const rng = createSeededRng(
      hash2D(this.state.world.seed ^ idHash ^ ((nowMs / 1000) | 0), enemy.cx || 0, enemy.cy || 0)
    );

    const results = [];
    for (let i = 0; i < def.lootTable.length; i += 1) {
      const entry = def.lootTable[i];
      if (rng() > entry.chance) continue;
      const qty =
        entry.minQty + Math.floor(rng() * (entry.maxQty - entry.minQty + 1));
      const qualityRoll = rng();
      const qualityTier = qualityRoll > 0.85 ? 2 : 1;
      results.push(
        createMaterialInstance(entry.materialId, {
          quantity: qty,
          qualityTier,
        })
      );
    }
    return results;
  }
}
