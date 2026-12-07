import { GAME_CONFIG } from '../config/gameConfig.js';
import { clamp, createSeededRng, distanceSq, hash2D, resolveFacing8 } from '../core/MathUtils.js';
import { getEnemyDef } from '../data/entities.js';

export class EnemyAISystem {
  constructor({ gameState, spatialGrid, eventBus }) {
    this.state = gameState;
    this.spatialGrid = spatialGrid;
    this.eventBus = eventBus;
    this.combatSystem = null;

    this._respawnQueue = new Map(); // enemyId -> { respawnAt, template }
    this._nearbyProps = [];
    this._maxWorldX = GAME_CONFIG.WORLD_CHUNKS_X * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    this._maxWorldY = GAME_CONFIG.WORLD_CHUNKS_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE;

    this._baseMinX = GAME_CONFIG.BASE_CHUNK_X * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    this._baseMaxX = this._baseMinX + GAME_CONFIG.CHUNK_PIXEL_SIZE;
    this._baseMinY = GAME_CONFIG.BASE_CHUNK_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    this._baseMaxY = this._baseMinY + GAME_CONFIG.CHUNK_PIXEL_SIZE;

    this._unsubs = [];
    if (this.eventBus) {
      this._unsubs.push(
        this.eventBus.on('CHUNKS_UPDATED', (diff) => {
          this.syncWithChunkDiff(diff);
        })
      );
    }
  }

  setCombatSystem(combatSystem) {
    this.combatSystem = combatSystem;
  }

  isInsideSafeZone(x, y, margin = 20) {
    return (
      x >= this._baseMinX - margin &&
      x <= this._baseMaxX + margin &&
      y >= this._baseMinY - margin &&
      y <= this._baseMaxY + margin
    );
  }

  syncInitialChunks(activeChunks, nowMs = Date.now()) {
    for (const chunk of activeChunks.values()) {
      this.spawnEnemiesForChunk(chunk, nowMs);
    }
  }

  syncWithChunkDiff(diff, nowMs = Date.now()) {
    if (diff?.unloaded) {
      for (let i = 0; i < diff.unloaded.length; i += 1) {
        const chunkKey = diff.unloaded[i].key;
        for (const [enemyId, enemy] of this.state.world.activeEnemies.entries()) {
          if (enemy.chunkKey === chunkKey) {
            this.state.world.activeEnemies.delete(enemyId);
            if (this.state.player.lockedTargetEnemyId === enemyId) {
              this.state.player.lockedTargetEnemyId = null;
            }
          }
        }
      }
    }

    if (diff?.loaded) {
      for (let i = 0; i < diff.loaded.length; i += 1) {
        this.spawnEnemiesForChunk(diff.loaded[i], nowMs);
      }
    }
  }

  spawnEnemiesForChunk(chunk, nowMs = Date.now()) {
    if (!chunk || chunk.zoneId === 'homestead_base') return;

    for (const en of this.state.world.activeEnemies.values()) {
      if (en.chunkKey === chunk.key) return;
    }

    const rng = createSeededRng(hash2D(this.state.world.seed ^ 0x5f3759df, chunk.cx, chunk.cy));
    const isOuter = chunk.zoneId === 'deep_forest' || chunk.zoneId === 'iron_hills';
    const spawnCount = isOuter ? 3 : 2;
    const pad = 120;

    for (let i = 0; i < spawnCount; i += 1) {
      const id = `enemy_${chunk.key}_${i}`;
      const pending = this._respawnQueue.get(id);
      if (pending && pending.respawnAt > nowMs) {
        continue;
      }
      if (pending) {
        this._respawnQueue.delete(id);
      }

      let enemyTypeId = 'enemy_forest_wolf';
      if (chunk.zoneId === 'deep_forest') {
        if (i === 0) enemyTypeId = 'enemy_wild_boar';
        else if (i === 1 && rng() > 0.35) enemyTypeId = 'enemy_dire_wolf';
        else enemyTypeId = rng() > 0.55 ? 'enemy_wild_boar' : 'enemy_forest_wolf';
      } else if (chunk.zoneId === 'iron_hills') {
        if (i === 0) enemyTypeId = 'enemy_dire_wolf';
        else enemyTypeId = rng() > 0.45 ? 'enemy_wild_boar' : 'enemy_dire_wolf';
      } else {
        enemyTypeId = rng() > 0.68 ? 'enemy_wild_boar' : 'enemy_forest_wolf';
      }

      const sx = chunk.originX + pad + rng() * (GAME_CONFIG.CHUNK_PIXEL_SIZE - pad * 2);
      const sy = chunk.originY + pad + rng() * (GAME_CONFIG.CHUNK_PIXEL_SIZE - pad * 2);

      const enemy = this.createEnemyInstance(id, chunk.key, chunk.cx, chunk.cy, enemyTypeId, sx, sy);
      if (enemy) {
        this.state.world.activeEnemies.set(enemy.id, enemy);
      }
    }
  }

  createEnemyInstance(id, chunkKey, cx, cy, enemyTypeId, x, y) {
    const def = getEnemyDef(enemyTypeId);
    if (!def) return null;
    return {
      id,
      chunkKey,
      cx,
      cy,
      enemyTypeId: def.id,
      nameId: def.nameId,
      spriteKey: def.spriteKey,
      x,
      y,
      homeX: x,
      homeY: y,
      radius: def.radius,
      hp: def.maxHp,
      maxHp: def.maxHp,
      defense: def.defense,
      damage: def.damage,
      moveSpeed: def.moveSpeed,
      aggroRadius: def.aggroRadius,
      leashRadius: def.leashRadius,
      attackRange: def.attackRange,
      telegraphSec: def.telegraphSec,
      attackCooldownSec: def.attackCooldownSec,
      attackBehavior: def.attackBehavior || 'melee',
      chargeDistance: def.chargeDistance || 0,
      chargeSpeed: def.chargeSpeed || 0,
      comboHits: def.comboHits || 1,
      comboIntervalSec: def.comboIntervalSec || 0.35,
      facing: 's',
      aiState: 'PATROL', // PATROL | CHASE | TELEGRAPH | CHARGE | ATTACK | COOLDOWN | RETURN
      patrolTargetX: x,
      patrolTargetY: y,
      patrolWaitMs: 900,
      telegraphTimerMs: 0,
      telegraphTotalMs: def.telegraphSec * 1000,
      telegraphStartX: x,
      telegraphStartY: y,
      telegraphX: x,
      telegraphY: y,
      telegraphRadius: 42,
      chargeDirX: 0,
      chargeDirY: 0,
      chargeTimerMs: 0,
      chargeHitApplied: false,
      comboRemaining: 0,
      cooldownTimerMs: 0,
      hitFlashMs: 0,
      bleedTicksLeft: 0,
      bleedAccumMs: 0,
      bleedDamage: 0,
    };
  }

  scheduleEnemyRespawn(enemy, respawnAt) {
    this._respawnQueue.set(enemy.id, {
      respawnAt,
      chunkKey: enemy.chunkKey,
      cx: enemy.cx,
      cy: enemy.cy,
      enemyTypeId: enemy.enemyTypeId,
      homeX: enemy.homeX,
      homeY: enemy.homeY,
    });
  }

  processEnemyRespawns(nowMs = Date.now()) {
    for (const [id, entry] of this._respawnQueue.entries()) {
      if (entry.respawnAt > nowMs) continue;
      if (!this.state.world.activeChunks.has(entry.chunkKey)) continue;
      this._respawnQueue.delete(id);
      if (!this.state.world.activeEnemies.has(id)) {
        const enemy = this.createEnemyInstance(
          id,
          entry.chunkKey,
          entry.cx,
          entry.cy,
          entry.enemyTypeId,
          entry.homeX,
          entry.homeY
        );
        if (enemy) {
          this.state.world.activeEnemies.set(id, enemy);
        }
      }
    }
  }

  update(dtSec, nowMs = Date.now()) {
    const dtMs = dtSec * 1000;
    const p = this.state.player;
    const playerInSafeZone = this.isInsideSafeZone(p.x, p.y, 0);

    for (const enemy of this.state.world.activeEnemies.values()) {
      if (!enemy || enemy.hp <= 0) continue;

      if (enemy.hitFlashMs > 0) {
        enemy.hitFlashMs = Math.max(0, enemy.hitFlashMs - dtMs);
      }

      // Tick bleed status
      if (enemy.bleedTicksLeft > 0) {
        enemy.bleedAccumMs += dtMs;
        if (enemy.bleedAccumMs >= 1000) {
          enemy.bleedAccumMs -= 1000;
          enemy.bleedTicksLeft -= 1;
          if (this.combatSystem) {
            this.combatSystem.applyBleedDamage(enemy, enemy.bleedDamage, nowMs);
          }
          if (enemy.hp <= 0) continue;
        }
      }

      const pdx = p.x - enemy.x;
      const pdy = p.y - enemy.y;
      const distToPlayerSq = pdx * pdx + pdy * pdy;
      const distToPlayer = Math.sqrt(distToPlayerSq);
      const hdx = enemy.x - enemy.homeX;
      const hdy = enemy.y - enemy.homeY;
      const distFromHome = Math.sqrt(hdx * hdx + hdy * hdy);

      switch (enemy.aiState) {
        case 'PATROL': {
          if (!playerInSafeZone && distToPlayer <= enemy.aggroRadius) {
            enemy.aiState = 'CHASE';
            break;
          }
          if (enemy.patrolWaitMs > 0) {
            enemy.patrolWaitMs -= dtMs;
            if (enemy.patrolWaitMs <= 0) {
              const angle = ((enemy.x + enemy.y + nowMs) % 628) / 100;
              enemy.patrolTargetX = enemy.homeX + Math.cos(angle) * 65;
              enemy.patrolTargetY = enemy.homeY + Math.sin(angle) * 65;
            }
          } else {
            const moved = this._moveToward(
              enemy,
              enemy.patrolTargetX,
              enemy.patrolTargetY,
              enemy.moveSpeed * 0.45,
              dtSec
            );
            if (moved < 8) {
              enemy.patrolWaitMs = 1400;
            }
          }
          break;
        }

        case 'CHASE': {
          if (playerInSafeZone || distFromHome > enemy.leashRadius) {
            enemy.aiState = 'RETURN';
            break;
          }
          if (distToPlayer <= enemy.attackRange) {
            enemy.aiState = 'TELEGRAPH';
            enemy.telegraphTotalMs = enemy.telegraphSec * 1000;
            enemy.telegraphTimerMs = enemy.telegraphTotalMs;
            enemy.telegraphStartX = enemy.x;
            enemy.telegraphStartY = enemy.y;
            enemy.comboRemaining = Math.max(0, (enemy.comboHits || 1) - 1);

            if (enemy.attackBehavior === 'charge') {
              const len = Math.max(1, distToPlayer);
              enemy.chargeDirX = pdx / len;
              enemy.chargeDirY = pdy / len;
              const chargeDist = enemy.chargeDistance || 155;
              enemy.telegraphX = clamp(
                enemy.x + enemy.chargeDirX * chargeDist,
                enemy.radius + 8,
                this._maxWorldX - enemy.radius - 8
              );
              enemy.telegraphY = clamp(
                enemy.y + enemy.chargeDirY * chargeDist,
                enemy.radius + 8,
                this._maxWorldY - enemy.radius - 8
              );
            } else {
              enemy.telegraphX = p.x;
              enemy.telegraphY = p.y;
            }

            enemy.facing = resolveFacing8(pdx, pdy, enemy.facing);
            this.eventBus?.emit('ENEMY_TELEGRAPH_START', {
              enemyId: enemy.id,
              x: enemy.telegraphX,
              y: enemy.telegraphY,
              startX: enemy.telegraphStartX,
              startY: enemy.telegraphStartY,
              attackBehavior: enemy.attackBehavior,
              radius: enemy.telegraphRadius,
            });
            break;
          }
          this._moveToward(enemy, p.x, p.y, enemy.moveSpeed, dtSec);
          break;
        }

        case 'TELEGRAPH': {
          enemy.telegraphTimerMs -= dtMs;
          if (enemy.telegraphTimerMs <= 0) {
            if (enemy.attackBehavior === 'charge') {
              enemy.aiState = 'CHARGE';
              const chargeDist = enemy.chargeDistance || 155;
              const chargeSpeed = Math.max(120, enemy.chargeSpeed || 390);
              enemy.chargeTimerMs = Math.round((chargeDist / chargeSpeed) * 1000);
              enemy.chargeHitApplied = false;
            } else {
              enemy.aiState = 'ATTACK';
              const hitRadius = enemy.telegraphRadius + p.radius;
              const dSq = distanceSq(p.x, p.y, enemy.telegraphX, enemy.telegraphY);
              if (!playerInSafeZone && dSq <= hitRadius * hitRadius && this.combatSystem) {
                this.combatSystem.applyDamageToPlayer(enemy.damage, nowMs, enemy);
              }
              if (enemy.comboRemaining > 0 && !playerInSafeZone) {
                enemy.comboRemaining -= 1;
                enemy.aiState = 'TELEGRAPH';
                enemy.telegraphTotalMs = (enemy.comboIntervalSec || 0.35) * 1000;
                enemy.telegraphTimerMs = enemy.telegraphTotalMs;
                enemy.telegraphStartX = enemy.x;
                enemy.telegraphStartY = enemy.y;
                enemy.telegraphX = p.x;
                enemy.telegraphY = p.y;
                enemy.facing = resolveFacing8(p.x - enemy.x, p.y - enemy.y, enemy.facing);
              } else {
                enemy.aiState = 'COOLDOWN';
                enemy.cooldownTimerMs = enemy.attackCooldownSec * 1000;
              }
            }
          }
          break;
        }

        case 'CHARGE': {
          enemy.chargeTimerMs -= dtMs;
          const step = (enemy.chargeSpeed || 390) * dtSec;
          const nextX = enemy.x + enemy.chargeDirX * step;
          const nextY = enemy.y + enemy.chargeDirY * step;

          if (this.isInsideSafeZone(nextX, nextY, enemy.radius + 8)) {
            enemy.aiState = 'RETURN';
            break;
          }

          enemy.x = clamp(nextX, enemy.radius + 8, this._maxWorldX - enemy.radius - 8);
          enemy.y = clamp(nextY, enemy.radius + 8, this._maxWorldY - enemy.radius - 8);
          this._resolveEnemyObstacles(enemy);

          const contactRadius = enemy.radius + p.radius + 10;
          if (
            !enemy.chargeHitApplied &&
            !playerInSafeZone &&
            distanceSq(enemy.x, enemy.y, p.x, p.y) <= contactRadius * contactRadius &&
            this.combatSystem
          ) {
            enemy.chargeHitApplied = true;
            this.combatSystem.applyDamageToPlayer(enemy.damage, nowMs, enemy);
          }

          if (enemy.chargeTimerMs <= 0) {
            enemy.aiState = 'COOLDOWN';
            enemy.cooldownTimerMs = enemy.attackCooldownSec * 1000;
          }
          break;
        }

        case 'COOLDOWN': {
          enemy.cooldownTimerMs -= dtMs;
          if (enemy.cooldownTimerMs <= 0) {
            enemy.aiState =
              !playerInSafeZone && distFromHome <= enemy.leashRadius ? 'CHASE' : 'RETURN';
          }
          break;
        }

        case 'RETURN': {
          if (!playerInSafeZone && distToPlayer <= enemy.aggroRadius * 0.8 && distFromHome < enemy.leashRadius * 0.7) {
            enemy.aiState = 'CHASE';
            break;
          }
          const remaining = this._moveToward(
            enemy,
            enemy.homeX,
            enemy.homeY,
            enemy.moveSpeed * 1.15,
            dtSec
          );
          if (remaining < 10) {
            enemy.hp = enemy.maxHp;
            enemy.aiState = 'PATROL';
            enemy.patrolWaitMs = 900;
          }
          break;
        }

        default:
          enemy.aiState = 'PATROL';
          break;
      }
    }
  }

  _moveToward(enemy, targetX, targetY, speed, dtSec) {
    const dx = targetX - enemy.x;
    const dy = targetY - enemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 1) return dist;

    const step = Math.min(dist, speed * dtSec);
    const nx = dx / dist;
    const ny = dy / dist;
    const nextX = enemy.x + nx * step;
    const nextY = enemy.y + ny * step;

    // Prevent enemies from entering Kamp Awal safe zone
    if (this.isInsideSafeZone(nextX, nextY, enemy.radius + 8)) {
      enemy.aiState = 'RETURN';
      return dist;
    }

    enemy.x = clamp(nextX, enemy.radius + 8, this._maxWorldX - enemy.radius - 8);
    enemy.y = clamp(nextY, enemy.radius + 8, this._maxWorldY - enemy.radius - 8);
    enemy.facing = resolveFacing8(nx, ny, enemy.facing);

    this._resolveEnemyObstacles(enemy);
    return dist - step;
  }

  _resolveEnemyObstacles(enemy) {
    if (!this.spatialGrid) return;
    this.spatialGrid.queryRadius(enemy.x, enemy.y, enemy.radius + 28, this._nearbyProps);
    for (let i = 0; i < this._nearbyProps.length; i += 1) {
      const obs = this._nearbyProps[i];
      if (!obs.solid) continue;
      const minDist = enemy.radius + obs.radius;
      const dx = enemy.x - obs.x;
      const dy = enemy.y - obs.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = minDist - dist;
        enemy.x += (dx / dist) * overlap;
        enemy.y += (dy / dist) * overlap;
      }
    }
  }

  destroy() {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]();
    }
    this._unsubs = [];
  }
}
