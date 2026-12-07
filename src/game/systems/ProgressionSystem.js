import { GAME_CONFIG } from '../config/gameConfig.js';
import { getResourceNodeDef } from '../data/entities.js';

export function computeXpToNext(level) {
  const safeLevel = Math.max(1, level || 1);
  return Math.round(100 * Math.pow(1.35, safeLevel - 1));
}

export function computeBaseMaxHp(level) {
  const safeLevel = Math.max(1, level || 1);
  return GAME_CONFIG.PLAYER_MAX_HP + (safeLevel - 1) * 10;
}

export function computeBaseMaxStamina(level) {
  const safeLevel = Math.max(1, level || 1);
  return GAME_CONFIG.PLAYER_MAX_STAMINA + (safeLevel - 1) * 5;
}

export class ProgressionSystem {
  constructor({ gameState, equipmentSystem = null, worldChunkSystem = null, eventBus }) {
    this.state = gameState;
    this.equipmentSystem = equipmentSystem;
    this.worldChunkSystem = worldChunkSystem;
    this.eventBus = eventBus;

    this._unsubs = [];
    if (this.eventBus) {
      this._unsubs.push(
        this.eventBus.on('NODE_DEPLETED', (payload) => {
          const def = getResourceNodeDef(payload.kind);
          if (def && def.xpReward > 0) {
            this.grantXp(def.xpReward, 'gathering');
          }
        }),
        this.eventBus.on('CRAFT_COMPLETED', () => {
          this.grantXp(12, 'crafting');
        }),
        this.eventBus.on('ENEMY_KILLED', (payload) => {
          if (payload.xpReward > 0) {
            this.grantXp(payload.xpReward, 'combat');
          }
        })
      );
    }
  }

  grantXp(amount, source = 'combat') {
    const gain = Math.max(0, Math.round(amount || 0));
    if (gain <= 0) return { ok: false, levelsGained: 0 };

    const p = this.state.player;
    p.level = Math.max(1, p.level || 1);
    p.xp = Math.max(0, (p.xp || 0) + gain);
    p.xpToNext = p.xpToNext || computeXpToNext(p.level);

    let levelsGained = 0;
    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      levelsGained += 1;
      p.xpToNext = computeXpToNext(p.level);
    }

    if (levelsGained > 0) {
      p.maxStamina = computeBaseMaxStamina(p.level);
      if (this.equipmentSystem) {
        this.equipmentSystem.recalculateDerivedStats();
      } else {
        p.maxHp = computeBaseMaxHp(p.level) + (p.derivedStats?.bonusMaxHp || 0);
      }
      p.hp = p.maxHp;
      p.stamina = p.maxStamina;

      this.eventBus?.emit('PLAYER_LEVEL_UP', {
        level: p.level,
        levelsGained,
        maxHp: p.maxHp,
        maxStamina: p.maxStamina,
        x: p.x,
        y: p.y,
      });
    }

    this.state.dirtyStores.player = true;
    this.state.uiFlags.hudDirty = true;
    this.eventBus?.emit('PLAYER_XP_GAINED', {
      amount: gain,
      source,
      level: p.level,
      xp: p.xp,
      xpToNext: p.xpToNext,
    });

    return { ok: true, gain, levelsGained, level: p.level };
  }

  updateWellFed(dtMs, nowMs = Date.now()) {
    const p = this.state.player;
    if ((p.wellFedUntilMs || 0) <= nowMs) {
      p.wellFedTickAccumMs = 0;
      return false;
    }

    p.wellFedTickAccumMs = (p.wellFedTickAccumMs || 0) + dtMs;
    let healed = false;

    while (p.wellFedTickAccumMs >= 5000) {
      p.wellFedTickAccumMs -= 5000;
      if (p.hp > 0 && p.hp < p.maxHp) {
        const before = p.hp;
        const regenAmount = p.wellFedHpRegen || 2;
        p.hp = Math.min(p.maxHp, p.hp + regenAmount);
        if (p.hp > before) {
          healed = true;
          this.state.dirtyStores.player = true;
          this.state.uiFlags.hudDirty = true;
          this.eventBus?.emit('WELL_FED_REGEN', {
            amount: p.hp - before,
            hp: p.hp,
            maxHp: p.maxHp,
          });
        }
      }
    }

    return healed;
  }

  respawnPlayerAtBase(nowMs = Date.now()) {
    const p = this.state.player;
    const baseX =
      GAME_CONFIG.BASE_CHUNK_X * GAME_CONFIG.CHUNK_PIXEL_SIZE +
      GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;
    const baseY =
      GAME_CONFIG.BASE_CHUNK_Y * GAME_CONFIG.CHUNK_PIXEL_SIZE +
      GAME_CONFIG.CHUNK_PIXEL_SIZE * 0.5;

    p.x = baseX;
    p.y = baseY;
    p.prevX = baseX;
    p.prevY = baseY;
    p.vx = 0;
    p.vy = 0;
    p.dodgeTimerMs = 0;
    p.dodgeCooldownMs = 0;
    p.actionTimerMs = 0;
    p.actionCooldownMs = 0;
    p.state = 'IDLE';
    p.nearbyEnemy = null;
    p.nearbyTarget = null;
    p.invulnerableUntilMs = nowMs + 1500;
    p.hp = p.maxHp;
    p.stamina = p.maxStamina;

    if (this.worldChunkSystem) {
      this.worldChunkSystem.syncActiveWindow(true, nowMs);
    }

    this.state.dirtyStores.player = true;
    this.state.uiFlags.hudDirty = true;
    this.state.uiFlags.minimapDirty = true;

    // MVP rule: NO items are lost on death
    this.eventBus?.emit('PLAYER_TELEPORTED', { x: p.x, y: p.y });
    this.eventBus?.emit('PLAYER_RESPAWNED', { x: p.x, y: p.y, lostItems: false });
    return { ok: true, x: p.x, y: p.y, lostItems: false };
  }

  destroy() {
    for (let i = 0; i < this._unsubs.length; i += 1) {
      this._unsubs[i]();
    }
    this._unsubs = [];
  }
}
