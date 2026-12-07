import { GAME_CONFIG } from '../config/gameConfig.js';
import { createMaterialInstance } from '../core/AttributeUtils.js';
import { clamp, createSeededRng, distanceSq, hash2D, resolveFacing8 } from '../core/MathUtils.js';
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

  _getLockedEnemy(p) {
    if (!p.lockedTargetEnemyId || !this.state.world.activeEnemies) return null;
    const locked = this.state.world.activeEnemies.get(p.lockedTargetEnemyId);
    if (!locked || locked.hp <= 0) {
      p.lockedTargetEnemyId = null;
      return null;
    }
    return locked;
  }

  performPlayerAttack(nowMs = Date.now(), options = {}) {
    const p = this.state.player;
    if (!options.bypassCooldown && (p.actionCooldownMs > 0 || p.state === 'DODGE')) {
      return { ok: false, reason: 'COOLDOWN' };
    }

    const lockedEnemy = this._getLockedEnemy(p);
    if (lockedEnemy) {
      const ldx = lockedEnemy.x - p.x;
      const ldy = lockedEnemy.y - p.y;
      if (ldx * ldx + ldy * ldy > 1) {
        p.facing = resolveFacing8(ldx, ldy, p.facing);
      }
    }

    const stats = p.derivedStats || { attackDamage: 5, attackSpeed: 1.0, critChancePct: 2 };
    const facingVec = FACING_VECTORS[p.facing] || FACING_VECTORS.s;
    const weapon = this.equipmentSystem ? this.equipmentSystem.getEquippedItem('weapon') : null;
    const isRanged = weapon?.weaponSubtype === 'ranged';

    if (isRanged) {
      return this._performRangedAttack(p, stats, facingVec, weapon, nowMs, options, lockedEnemy);
    }

    p.actionCooldownMs = Math.round(650 / Math.max(0.5, stats.attackSpeed || 1));

    const baseReach = 86;
    const weaponTraits = weapon?.traits || [];
    const hasArmorPiercer = weaponTraits.includes('trait_armor_piercer');
    const hasSwiftStrike = weaponTraits.includes('trait_swift_strike');
    const hasSerratedEdge = weaponTraits.includes('trait_serrated_edge');
    const hasSerrated = hasSerratedEdge || weaponTraits.includes('trait_bergerigi');
    const serratedChance = hasSerratedEdge
      ? getTraitById('trait_serrated_edge')?.effectValue ?? 0.35
      : getTraitById('trait_bergerigi')?.effectValue ?? 0.15;

    if (hasSwiftStrike) {
      p.actionCooldownMs = Math.round(p.actionCooldownMs * 0.82);
    } else if (weaponTraits.includes('trait_ringan') || weaponTraits.includes('trait_lentur')) {
      p.actionCooldownMs = Math.round(p.actionCooldownMs * 0.92);
    }

    const damageTraitBonus =
      (hasArmorPiercer ? 1.12 : 1.0) * (weaponTraits.includes('trait_tajam') ? 1.08 : 1.0);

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
      const isLockedTarget = lockedEnemy && enemy.id === lockedEnemy.id;

      // Directional melee arc (dot >= 0.1 or close contact <= 40px or locked target)
      if (!isLockedTarget && dist > 40) {
        const dot = (dx / dist) * facingVec.x + (dy / dist) * facingVec.y;
        if (dot < 0.1) continue;
      }

      const critRoll = options.forceCrit === true ? 0 : rng() * 100;
      const isCrit = options.forceCrit === false ? false : critRoll < (stats.critChancePct || 2);
      const rawDamage = (stats.attackDamage || 5) * damageTraitBonus * (isCrit ? 1.5 : 1.0);
      const effectiveDefense = hasArmorPiercer ? (enemy.defense || 0) * 0.5 : enemy.defense || 0;
      const damage = calculateMitigatedDamage(rawDamage, effectiveDefense);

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

      // Trait Bergerigi / Mata Bergigi Tajam: menerapkan efek pendarahan (bleed DoT)
      let appliedBleed = false;
      if (enemy.hp > 0 && hasSerrated) {
        const bleedRoll = options.forceBleed === true ? 0 : rng();
        if (options.forceBleed !== false && bleedRoll <= serratedChance) {
          enemy.bleedTicksLeft = 3;
          enemy.bleedAccumMs = 0;
          enemy.bleedDamage = Math.max(
            2,
            Math.round((stats.attackDamage || 5) * (hasSerratedEdge ? 0.28 : 0.18))
          );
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

  _performRangedAttack(p, stats, facingVec, weapon, nowMs, options = {}, lockedEnemy = null) {
    const bagItems = this.inventory ? this.inventory.getBagItems() : [];
    const arrowItem = bagItems.find(
      (it) =>
        it.quantity > 0 &&
        (it.category === 'ammo' || (Array.isArray(it.tags) && it.tags.includes('arrow')))
    );

    if (!arrowItem) {
      this.eventBus?.emit('ATTACK_REJECTED', {
        reason: 'NO_AMMO',
        weaponId: weapon.templateId,
      });
      return { ok: false, reason: 'NO_AMMO' };
    }

    const weaponTraits = weapon?.traits || [];
    const arrowTraits = arrowItem?.traits || [];
    const combinedTraits = [...weaponTraits, ...arrowTraits];

    const hasArmorPiercer = combinedTraits.includes('trait_armor_piercer');
    const hasSwiftStrike = combinedTraits.includes('trait_swift_strike');
    const hasSerratedEdge = combinedTraits.includes('trait_serrated_edge');
    const hasSerrated = hasSerratedEdge || combinedTraits.includes('trait_bergerigi');
    const serratedChance = hasSerratedEdge
      ? getTraitById('trait_serrated_edge')?.effectValue ?? 0.35
      : getTraitById('trait_bergerigi')?.effectValue ?? 0.15;

    let cooldownMs = Math.round(620 / Math.max(0.5, stats.attackSpeed || 1));
    if (hasSwiftStrike) {
      cooldownMs = Math.round(cooldownMs * 0.82);
    } else if (combinedTraits.includes('trait_ringan') || combinedTraits.includes('trait_lentur')) {
      cooldownMs = Math.round(cooldownMs * 0.92);
    }
    p.actionCooldownMs = cooldownMs;

    this.inventory.removeQuantity(arrowItem.instanceId, 1);

    const rangePx = weapon.rangePx || weapon.derivedStats?.rangePx || 260;
    const activeEnemies = this.state.world.activeEnemies;

    // Prioritaskan musuh yang dikunci; fallback auto-aim ke musuh terdekat di kerucut arah hadap
    let dirX = facingVec.x;
    let dirY = facingVec.y;
    let aimedAtLocked = false;

    if (lockedEnemy && lockedEnemy.hp > 0) {
      const ldx = lockedEnemy.x - p.x;
      const ldy = lockedEnemy.y - p.y;
      const ldist = Math.hypot(ldx, ldy);
      if (ldist > 1) {
        dirX = ldx / ldist;
        dirY = ldy / ldist;
        p.facing = resolveFacing8(dirX, dirY, p.facing);
        aimedAtLocked = true;
      }
    }

    if (!aimedAtLocked && activeEnemies && activeEnemies.size > 0) {
      let bestAutoDist = Infinity;
      for (const enemy of activeEnemies.values()) {
        if (!enemy || enemy.hp <= 0) continue;
        const dx = enemy.x - p.x;
        const dy = enemy.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 1 || dist > rangePx + (enemy.radius || 16)) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const dot = nx * facingVec.x + ny * facingVec.y;
        if (dot >= 0.35 && dist < bestAutoDist) {
          bestAutoDist = dist;
          dirX = nx;
          dirY = ny;
        }
      }
      if (bestAutoDist < Infinity) {
        p.facing = resolveFacing8(dirX, dirY, p.facing);
      }
    }

    // Raycast sepanjang (dirX, dirY) hingga rangePx untuk mencari target pertama
    let hitEnemy = null;
    let hitProj = Infinity;
    if (activeEnemies && activeEnemies.size > 0) {
      for (const enemy of activeEnemies.values()) {
        if (!enemy || enemy.hp <= 0) continue;
        const dx = enemy.x - p.x;
        const dy = enemy.y - p.y;
        const proj = dx * dirX + dy * dirY;
        const radius = (enemy.radius || 16) + 12;
        if (proj < 0 || proj > rangePx + radius) continue;
        const perpSq = dx * dx + dy * dy - proj * proj;
        if (perpSq <= radius * radius && proj < hitProj) {
          hitProj = proj;
          hitEnemy = enemy;
        }
      }
    }

    const toX = hitEnemy ? hitEnemy.x : p.x + dirX * rangePx;
    const toY = hitEnemy ? hitEnemy.y : p.y + dirY * rangePx;
    const hitEnemies = [];

    if (hitEnemy) {
      const rng = options.rng || Math.random;
      const damageTraitBonus =
        (hasArmorPiercer ? 1.12 : 1.0) * (combinedTraits.includes('trait_tajam') ? 1.08 : 1.0);
      const arrowBonus =
        (arrowItem.ammoStats?.bonusDamage || 6) +
        Math.round((arrowItem.attributes?.ketajaman || 0) * 0.15);
      const critRoll = options.forceCrit === true ? 0 : rng() * 100;
      const isCrit = options.forceCrit === false ? false : critRoll < (stats.critChancePct || 2);
      const rawDamage =
        ((stats.attackDamage || 16) + arrowBonus) * damageTraitBonus * (isCrit ? 1.5 : 1.0);
      const effectiveDefense = hasArmorPiercer
        ? (hitEnemy.defense || 0) * 0.5
        : hitEnemy.defense || 0;
      const damage = calculateMitigatedDamage(rawDamage, effectiveDefense);

      hitEnemy.hp = Math.max(0, hitEnemy.hp - damage);
      hitEnemy.hitFlashMs = 150;

      // Knockback ringan arah anak panah
      const maxWorld =
        (this.state.world.chunkSizePx || GAME_CONFIG.CHUNK_PIXEL_SIZE) *
        GAME_CONFIG.WORLD_CHUNKS_X;
      const kb = 10;
      const pad = hitEnemy.radius || 16;
      const nextX = clamp(hitEnemy.x + dirX * kb, 0, maxWorld);
      const nextY = clamp(hitEnemy.y + dirY * kb, 0, maxWorld);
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
        hitEnemy.x = nextX;
        hitEnemy.y = nextY;
      }

      let appliedBleed = false;
      if (hitEnemy.hp > 0 && hasSerrated) {
        const bleedRoll = options.forceBleed === true ? 0 : rng();
        if (options.forceBleed !== false && bleedRoll <= serratedChance) {
          hitEnemy.bleedTicksLeft = 3;
          hitEnemy.bleedAccumMs = 0;
          hitEnemy.bleedDamage = Math.max(
            2,
            Math.round(((stats.attackDamage || 16) + arrowBonus) * (hasSerratedEdge ? 0.28 : 0.18))
          );
          appliedBleed = true;
        }
      }

      this.eventBus?.emit('ENEMY_HIT', {
        enemyId: hitEnemy.id,
        x: hitEnemy.x,
        y: hitEnemy.y,
        damage,
        isCrit,
        isBleed: false,
        appliedBleed,
        hp: hitEnemy.hp,
        maxHp: hitEnemy.maxHp,
      });

      hitEnemies.push({
        enemyId: hitEnemy.id,
        damage,
        isCrit,
        remainingHp: hitEnemy.hp,
        killed: hitEnemy.hp <= 0,
      });

      if (hitEnemy.hp <= 0) {
        this._handleEnemyKilled(hitEnemy, nowMs);
      } else if (hitEnemy.aiState === 'PATROL' || hitEnemy.aiState === 'RETURN') {
        hitEnemy.aiState = 'CHASE';
      }
    }

    if (weapon) {
      this.inventory.damageToolDurability(weapon.instanceId, 1);
      if (weapon.durability <= 0 && this.equipmentSystem) {
        this.equipmentSystem.recalculateDerivedStats();
      }
    }

    this.eventBus?.emit('PROJECTILE_FIRED', {
      fromX: p.x,
      fromY: p.y,
      toX,
      toY,
      hit: hitEnemies.length > 0,
      ammoTemplateId: arrowItem.templateId,
    });

    return {
      ok: true,
      isRanged: true,
      ammoConsumed: 1,
      hits: hitEnemies,
      toX,
      toY,
    };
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
    if (this.state.player.lockedTargetEnemyId === enemy.id) {
      this.state.player.lockedTargetEnemyId = null;
    }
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
