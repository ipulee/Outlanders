import { GAME_CONFIG } from '../config/gameConfig.js';
import { clamp, distanceSq, resolveFacing8 } from '../core/MathUtils.js';

export class MovementSystem {
  constructor(gameState, spatialGrid, worldChunkSystem, eventBus) {
    this.state = gameState;
    this.spatialGrid = spatialGrid;
    this.worldChunkSystem = worldChunkSystem;
    this.eventBus = eventBus;
    this._nearbyBuffer = [];
    this._maxWorldX = GAME_CONFIG.WORLD_CHUNKS_X * GAME_CONFIG.CHUNK_PIXEL_SIZE;
    this._maxWorldY = GAME_CONFIG.WORLD_CHUNKS_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE;
  }

  setMoveInput(moveX, moveY) {
    const lenSq = moveX * moveX + moveY * moveY;
    if (lenSq <= 0.0001) {
      this.state.input.moveX = 0;
      this.state.input.moveY = 0;
      this.state.input.magnitude = 0;
      return;
    }

    const len = Math.sqrt(lenSq);
    const clampedMag = clamp(len, 0, 1);
    this.state.input.moveX = (moveX / len) * clampedMag;
    this.state.input.moveY = (moveY / len) * clampedMag;
    this.state.input.magnitude = clampedMag;
  }

  triggerDodge(nowMs = Date.now()) {
    const p = this.state.player;
    if (p.dodgeTimerMs > 0 || p.dodgeCooldownMs > 0) {
      return { ok: false, reason: 'COOLDOWN' };
    }
    if (p.stamina < GAME_CONFIG.DODGE_STAMINA_COST) {
      return { ok: false, reason: 'LOW_STAMINA' };
    }

    let dirX = this.state.input.moveX;
    let dirY = this.state.input.moveY;
    const len = Math.hypot(dirX, dirY);
    if (len > 0.05) {
      dirX /= len;
      dirY /= len;
    } else {
      const vec = this._facingToVec(p.facing);
      dirX = vec.x;
      dirY = vec.y;
    }

    p.stamina = Math.max(0, p.stamina - GAME_CONFIG.DODGE_STAMINA_COST);
    p.dodgeDirX = dirX;
    p.dodgeDirY = dirY;
    p.dodgeTimerMs = GAME_CONFIG.DODGE_DURATION_MS;
    p.dodgeCooldownMs = GAME_CONFIG.DODGE_COOLDOWN_MS;
    p.invulnerableUntilMs = nowMs + GAME_CONFIG.DODGE_DURATION_MS + 40;
    p.state = 'DODGE';
    p.facing = resolveFacing8(dirX, dirY, p.facing);
    this.state.uiFlags.hudDirty = true;

    this.eventBus.emit('PLAYER_DODGED', { x: p.x, y: p.y, facing: p.facing });
    return { ok: true };
  }

  triggerPrimaryAction() {
    const p = this.state.player;
    if (p.actionCooldownMs > 0 || p.state === 'DODGE') {
      return { ok: false, reason: 'COOLDOWN' };
    }
    const attackSpeed = Math.max(0.6, p.derivedStats?.attackSpeed || 1.0);
    const hasEnemyPriority = Boolean(p.nearbyEnemy) || !p.nearbyTarget;
    p.actionTimerMs = 180;
    p.actionCooldownMs = hasEnemyPriority
      ? Math.max(220, Math.round(GAME_CONFIG.ACTION_COOLDOWN_MS / attackSpeed))
      : GAME_CONFIG.ACTION_COOLDOWN_MS;
    p.state = 'ACTION';

    const target = p.nearbyTarget;
    const enemyTarget = p.nearbyEnemy || null;
    const structureTarget = p.nearbyStructure || null;
    this.eventBus.emit('PLAYER_ACTION_TRIGGERED', {
      x: p.x,
      y: p.y,
      facing: p.facing,
      target,
      enemyTarget,
      structureTarget,
    });
    return { ok: true, target, enemyTarget, structureTarget };
  }

  returnToBase() {
    const p = this.state.player;
    p.x =
      GAME_CONFIG.BASE_CHUNK_X * GAME_CONFIG.CHUNK_PIXEL_SIZE +
      GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
    p.y =
      GAME_CONFIG.BASE_CHUNK_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE +
      GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
    p.vx = 0;
    p.vy = 0;
    p.dodgeTimerMs = 0;
    p.state = 'IDLE';
    this.worldChunkSystem.syncActiveWindow(true);
    this.state.uiFlags.minimapDirty = true;
    this.state.uiFlags.hudDirty = true;
    this.eventBus.emit('PLAYER_TELEPORTED', { x: p.x, y: p.y });
    return { ok: true };
  }

  update(dtSec, nowMs = Date.now()) {
    const dtMs = dtSec * 1000;
    const p = this.state.player;
    const prevX = p.x;
    const prevY = p.y;

    if (p.dodgeCooldownMs > 0) {
      p.dodgeCooldownMs = Math.max(0, p.dodgeCooldownMs - dtMs);
      this.state.uiFlags.hudDirty = true;
    }
    if (p.actionCooldownMs > 0) {
      p.actionCooldownMs = Math.max(0, p.actionCooldownMs - dtMs);
    }
    if (p.actionTimerMs > 0) {
      p.actionTimerMs = Math.max(0, p.actionTimerMs - dtMs);
    }

    if (p.dodgeTimerMs > 0) {
      p.dodgeTimerMs = Math.max(0, p.dodgeTimerMs - dtMs);
      p.vx = p.dodgeDirX * GAME_CONFIG.DODGE_SPEED;
      p.vy = p.dodgeDirY * GAME_CONFIG.DODGE_SPEED;
      p.state = 'DODGE';
    } else {
      const mag = this.state.input.magnitude;
      if (mag > 0.01) {
        const speedMult = p.derivedStats?.moveSpeedMultiplier || 1.0;
        const speed = GAME_CONFIG.PLAYER_SPEED * speedMult;
        p.vx = this.state.input.moveX * speed;
        p.vy = this.state.input.moveY * speed;
        p.facing = resolveFacing8(this.state.input.moveX, this.state.input.moveY, p.facing);
        p.state = p.actionTimerMs > 0 ? 'ACTION' : 'MOVE';
      } else {
        p.vx = 0;
        p.vy = 0;
        p.state = p.actionTimerMs > 0 ? 'ACTION' : 'IDLE';
      }

      if (p.stamina < p.maxStamina) {
        const wellFedMult = (p.wellFedUntilMs || 0) > nowMs ? 1.25 : 1.0;
        p.stamina = Math.min(
          p.maxStamina,
          p.stamina + GAME_CONFIG.STAMINA_REGEN_PER_SEC * wellFedMult * dtSec
        );
        this.state.uiFlags.hudDirty = true;
      }
    }

    if (p.vx !== 0 || p.vy !== 0) {
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      this._resolveCircularCollisions(p);

      const pad = p.radius + 8;
      p.x = clamp(p.x, pad, this._maxWorldX - pad);
      p.y = clamp(p.y, pad, this._maxWorldY - pad);

      if (p.x !== prevX || p.y !== prevY) {
        this.worldChunkSystem.syncActiveWindow(false);
        this.state.uiFlags.minimapDirty = true;
      }
    }

    this._updateNearbyTarget(p);
  }

  _resolveCircularCollisions(player) {
    this.spatialGrid.queryRadius(
      player.x,
      player.y,
      player.radius + 32,
      this._nearbyBuffer
    );

    // 2 passes for smooth corner sliding between adjacent obstacles
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < this._nearbyBuffer.length; i += 1) {
        const obs = this._nearbyBuffer[i];
        if (!obs.solid) continue;

        const minDist = player.radius + obs.radius;
        const dx = player.x - obs.x;
        const dy = player.y - obs.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const overlap = minDist - dist;
            player.x += (dx / dist) * overlap;
            player.y += (dy / dist) * overlap;
          } else {
            player.y += minDist;
          }
        }
      }
    }
  }

  _updateNearbyTarget(player) {
    this.spatialGrid.queryRadius(
      player.x,
      player.y,
      GAME_CONFIG.ACTION_RADIUS,
      this._nearbyBuffer
    );

    let closest = null;
    let closestDistSq = GAME_CONFIG.ACTION_RADIUS * GAME_CONFIG.ACTION_RADIUS;
    let closestStruct = null;
    let closestStructDistSq = GAME_CONFIG.ACTION_RADIUS * GAME_CONFIG.ACTION_RADIUS;

    for (let i = 0; i < this._nearbyBuffer.length; i += 1) {
      const item = this._nearbyBuffer[i];
      const dSq = distanceSq(player.x, player.y, item.x, item.y);

      if (item.actionType && dSq <= closestDistSq) {
        closestDistSq = dSq;
        closest = item;
      }

      const isInteractiveStructure =
        item.kind === 'base_structure'
          ? item.category === 'door' || item.category === 'storage' || item.category === 'station'
          : item.kind === 'camp_hearth' || item.kind === 'camp_workbench';

      if (isInteractiveStructure && dSq <= closestStructDistSq) {
        closestStructDistSq = dSq;
        closestStruct = item;
      }
    }

    const prevId = player.nearbyTarget ? player.nearbyTarget.id : null;
    const nextId = closest ? closest.id : null;
    if (prevId !== nextId) {
      player.nearbyTarget = closest
        ? {
            id: closest.id,
            chunkKey: closest.chunkKey,
            kind: closest.kind,
            actionType: closest.actionType,
            x: closest.x,
            y: closest.y,
          }
        : null;
      this.state.uiFlags.hudDirty = true;
    }

    const prevStructId = player.nearbyStructure ? player.nearbyStructure.id : null;
    const nextStructId = closestStruct ? closestStruct.id : null;
    const prevStructOpen = player.nearbyStructure ? Boolean(player.nearbyStructure.isOpen) : null;
    const nextStructOpen = closestStruct ? Boolean(closestStruct.isOpen) : null;
    if (prevStructId !== nextStructId || prevStructOpen !== nextStructOpen) {
      player.nearbyStructure = closestStruct
        ? {
            id: closestStruct.id,
            structureId: closestStruct.structureId || null,
            buildingId: closestStruct.buildingId || closestStruct.kind,
            category: closestStruct.category || 'station',
            stationType: closestStruct.stationType || null,
            isOpen: Boolean(closestStruct.isOpen),
            x: closestStruct.x,
            y: closestStruct.y,
          }
        : null;
      this.state.uiFlags.hudDirty = true;
    }

    let closestEnemy = null;
    let closestEnemyDistSq = 92 * 92;
    if (this.state.world.activeEnemies && this.state.world.activeEnemies.size > 0) {
      for (const enemy of this.state.world.activeEnemies.values()) {
        if (enemy.hp <= 0) continue;
        const reach = 86 + (enemy.radius || 16);
        const dSq = distanceSq(player.x, player.y, enemy.x, enemy.y);
        if (dSq <= reach * reach && dSq < closestEnemyDistSq) {
          closestEnemyDistSq = dSq;
          closestEnemy = enemy;
        }
      }
    }

    const prevEnemyId = player.nearbyEnemy ? player.nearbyEnemy.id : null;
    const nextEnemyId = closestEnemy ? closestEnemy.id : null;
    if (prevEnemyId !== nextEnemyId) {
      player.nearbyEnemy = closestEnemy
        ? {
            id: closestEnemy.id,
            enemyTypeId: closestEnemy.enemyTypeId,
            nameId: closestEnemy.nameId,
            x: closestEnemy.x,
            y: closestEnemy.y,
          }
        : null;
      this.state.uiFlags.hudDirty = true;
    }
  }

  _facingToVec(facing) {
    const map = {
      e: { x: 1, y: 0 },
      se: { x: 0.7071, y: 0.7071 },
      s: { x: 0, y: 1 },
      sw: { x: -0.7071, y: 0.7071 },
      w: { x: -1, y: 0 },
      nw: { x: -0.7071, y: -0.7071 },
      n: { x: 0, y: -1 },
      ne: { x: 0.7071, y: -0.7071 },
    };
    return map[facing] || map.s;
  }
}
