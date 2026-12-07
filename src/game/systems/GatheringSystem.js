import { createMaterialInstance } from '../core/AttributeUtils.js';
import { createSeededRng, hash2D } from '../core/MathUtils.js';
import { getResourceNodeDef } from '../data/entities.js';
import { GAME_CONFIG } from '../config/gameConfig.js';

export class GatheringSystem {
  constructor(gameState, spatialGrid, inventorySystem, worldChunkSystem, eventBus) {
    this.state = gameState;
    this.spatialGrid = spatialGrid;
    this.inventory = inventorySystem;
    this.worldChunkSystem = worldChunkSystem;
    this.eventBus = eventBus;
  }

  getAvailableActionsForNode(node) {
    if (!node) return [];
    const def = getResourceNodeDef(node.kind);
    if (!def) return [];
    if (!Array.isArray(def.gatherActions) || def.gatherActions.length === 0) {
      return [
        {
          id: 'default',
          labelId: null,
          actionType: def.actionType,
          requiredTool: def.requiredTool || null,
          hardnessTier: def.hardnessTier || 0,
          isPrimary: true,
          maxCharges: null,
          remaining: null,
        },
      ];
    }

    const actions = [];
    for (let i = 0; i < def.gatherActions.length; i += 1) {
      const act = def.gatherActions[i];
      if (act.isPrimary) {
        actions.push({
          id: act.id,
          labelId: act.labelId,
          actionType: act.actionType,
          requiredTool: act.requiredTool || null,
          hardnessTier: act.hardnessTier ?? def.hardnessTier ?? 0,
          isPrimary: true,
          maxCharges: null,
          remaining: null,
        });
      } else {
        const maxCharges = act.maxCharges || 1;
        const remaining =
          node.actionCharges && typeof node.actionCharges[act.id] === 'number'
            ? node.actionCharges[act.id]
            : maxCharges;
        if (remaining > 0) {
          actions.push({
            id: act.id,
            labelId: act.labelId,
            actionType: act.actionType,
            requiredTool: act.requiredTool || null,
            hardnessTier: act.hardnessTier ?? 0,
            isPrimary: false,
            maxCharges,
            remaining,
          });
        }
      }
    }
    return actions;
  }

  _resolveActionDef(def, actionId) {
    if (!Array.isArray(def.gatherActions) || def.gatherActions.length === 0) {
      return {
        id: 'default',
        labelId: null,
        actionType: def.actionType,
        requiredTool: def.requiredTool || null,
        hardnessTier: def.hardnessTier || 0,
        isPrimary: true,
        drops: def.drops,
      };
    }

    if (actionId) {
      const matched = def.gatherActions.find((a) => a.id === actionId);
      if (matched) return matched;
      return null;
    }

    return def.gatherActions.find((a) => a.isPrimary) || def.gatherActions[0];
  }

  interactWithTarget(targetMeta, nowMs = Date.now(), actionId = null) {
    if (!targetMeta) return { ok: false, reason: 'NO_TARGET' };

    const chunk = this.state.world.activeChunks.get(targetMeta.chunkKey);
    if (!chunk) return { ok: false, reason: 'CHUNK_INACTIVE' };

    const propIndex = chunk.props.findIndex((pr) => pr.id === targetMeta.id);
    if (propIndex === -1) return { ok: false, reason: 'NODE_MISSING' };

    const node = chunk.props[propIndex];
    const def = getResourceNodeDef(node.kind);
    if (!def) return { ok: false, reason: 'UNKNOWN_NODE' };

    const action = this._resolveActionDef(def, actionId);
    if (!action) return { ok: false, reason: 'UNKNOWN_ACTION' };

    const requiredTool = action.requiredTool !== undefined ? action.requiredTool : def.requiredTool;
    const hardnessTier = action.hardnessTier !== undefined ? action.hardnessTier : def.hardnessTier;

    let toolUsed = null;
    let power = 1;

    if (requiredTool) {
      toolUsed = this.inventory.getBestToolForType(requiredTool);
      if (!toolUsed) {
        this.eventBus.emit('GATHER_REJECTED', {
          reason: 'NO_TOOL',
          requiredTool,
          node,
        });
        return { ok: false, reason: 'NO_TOOL' };
      }

      if (toolUsed.toolTier < hardnessTier) {
        this.eventBus.emit('GATHER_REJECTED', {
          reason: 'TOOL_TIER_LOW',
          requiredTier: hardnessTier,
          toolTier: toolUsed.toolTier,
          node,
        });
        return { ok: false, reason: 'TOOL_TIER_LOW' };
      }

      power = toolUsed.derivedStats?.toolPower || 15;
    }

    if (!action.isPrimary) {
      if (!node.actionCharges) {
        node.actionCharges = {};
      }
      const maxCharges = action.maxCharges || 1;
      const currentRemaining =
        typeof node.actionCharges[action.id] === 'number'
          ? node.actionCharges[action.id]
          : maxCharges;

      if (currentRemaining <= 0) {
        this.eventBus.emit('GATHER_REJECTED', {
          reason: 'ACTION_EXHAUSTED',
          actionId: action.id,
          node,
        });
        return { ok: false, reason: 'ACTION_EXHAUSTED' };
      }

      const nextRemaining = currentRemaining - 1;
      node.actionCharges[action.id] = nextRemaining;
      const secRespawnAt =
        nextRemaining <= 0 ? nowMs + (action.respawnSec || 90) * 1000 : 0;

      this.worldChunkSystem.recordSecondaryActionState(
        chunk,
        node.id,
        action.id,
        nextRemaining,
        secRespawnAt
      );
      this.state.dirtyStores.worldChunks.add(chunk.key);

      if (def.nodeType === 'logging') {
        node.foliageDepleted =
          typeof node.actionCharges.gather_leaf === 'number' &&
          node.actionCharges.gather_leaf <= 0;
      }

      if (toolUsed) {
        this.inventory.damageToolDurability(toolUsed.instanceId, 1);
      }

      const secDrops = this._rollDeterministicDrops(
        chunk,
        node,
        { drops: action.drops || [] },
        `${action.id}_${maxCharges - nextRemaining}`
      );
      let totalOverflow = 0;
      const gainedSummary = [];

      for (let i = 0; i < secDrops.length; i += 1) {
        const matInst = secDrops[i];
        const res = this.inventory.addItem(matInst);
        totalOverflow += res.overflowQty;
        if (res.addedQty > 0) {
          gainedSummary.push({
            materialId: matInst.templateId,
            nameId: matInst.nameId,
            quantity: res.addedQty,
            qualityTier: matInst.qualityTier,
          });
        }
      }

      if (this.state.player.nearbyTarget?.id === node.id) {
        this.state.player.nearbyTarget.actions = this.getAvailableActionsForNode(node);
        this.state.uiFlags.hudDirty = true;
      }

      this.eventBus.emit('NODE_HIT', {
        propId: node.id,
        kind: node.kind,
        actionType: action.actionType,
        actionId: action.id,
        x: node.x,
        y: node.y,
        damage: 1,
        hp: node.hp,
        maxHp: node.maxHp,
      });

      this.eventBus.emit('NODE_SECONDARY_GATHERED', {
        propId: node.id,
        chunkKey: chunk.key,
        kind: node.kind,
        actionId: action.id,
        remaining: nextRemaining,
        maxCharges,
        foliageDepleted: Boolean(node.foliageDepleted),
        x: node.x,
        y: node.y,
        gained: gainedSummary,
        overflowQty: totalOverflow,
      });

      return {
        ok: true,
        depleted: false,
        secondaryDepleted: nextRemaining <= 0,
        actionId: action.id,
        remaining: nextRemaining,
        maxCharges,
        foliageDepleted: Boolean(node.foliageDepleted),
        gained: gainedSummary,
        overflowQty: totalOverflow,
      };
    }

    if (typeof node.hp !== 'number') {
      node.hp = def.maxHp;
      node.maxHp = def.maxHp;
    }

    const damage = def.maxHp <= 1 ? 1 : power;
    node.hp = Math.max(0, node.hp - damage);

    if (toolUsed) {
      this.inventory.damageToolDurability(toolUsed.instanceId, 1);
    }

    this.eventBus.emit('NODE_HIT', {
      propId: node.id,
      kind: node.kind,
      actionType: action.actionType || def.actionType,
      actionId: action.id,
      x: node.x,
      y: node.y,
      damage,
      hp: node.hp,
      maxHp: node.maxHp,
    });

    if (node.hp > 0) {
      return { ok: true, depleted: false, hp: node.hp, maxHp: node.maxHp };
    }

    // Node depleted: generate deterministic attribute-bearing drops
    const drops = this._rollDeterministicDrops(
      chunk,
      node,
      { drops: action.drops || def.drops },
      'primary'
    );
    let totalOverflow = 0;
    const gainedSummary = [];

    for (let i = 0; i < drops.length; i += 1) {
      const matInst = drops[i];
      const res = this.inventory.addItem(matInst);
      totalOverflow += res.overflowQty;
      if (res.addedQty > 0) {
        gainedSummary.push({
          materialId: matInst.templateId,
          nameId: matInst.nameId,
          quantity: res.addedQty,
          qualityTier: matInst.qualityTier,
        });
      }
    }

    // Remove from spatial grid & active chunk props, record respawn delta
    this.spatialGrid.remove(node.id);
    chunk.props.splice(propIndex, 1);
    if (this.state.player.nearbyTarget?.id === node.id) {
      this.state.player.nearbyTarget = null;
      this.state.uiFlags.hudDirty = true;
    }

    const respawnAt = nowMs + def.respawnSec * 1000;
    this.worldChunkSystem.recordDepletedNode(chunk, node.id, respawnAt);
    this.state.dirtyStores.worldChunks.add(chunk.key);

    this.eventBus.emit('NODE_DEPLETED', {
      propId: node.id,
      chunkKey: chunk.key,
      kind: node.kind,
      x: node.x,
      y: node.y,
      gained: gainedSummary,
      overflowQty: totalOverflow,
    });

    return {
      ok: true,
      depleted: true,
      gained: gainedSummary,
      overflowQty: totalOverflow,
    };
  }

  _rollDeterministicDrops(chunk, node, def, salt = '') {
    let idHash = 0;
    const keyStr = salt ? `${node.id}:${salt}` : node.id;
    for (let i = 0; i < keyStr.length; i += 1) {
      idHash = (idHash * 31 + keyStr.charCodeAt(i)) | 0;
    }
    const rng = createSeededRng(hash2D(this.state.world.seed ^ idHash, chunk.cx, chunk.cy));

    const isOuterForest =
      chunk.cx <= 0 ||
      chunk.cy <= 0 ||
      chunk.cx >= GAME_CONFIG.WORLD_CHUNKS_X - 1 ||
      chunk.cy >= GAME_CONFIG.WORLD_CHUNKS_Y - 1;

    const results = [];
    for (let i = 0; i < def.drops.length; i += 1) {
      const entry = def.drops[i];
      if (rng() > entry.chance) continue;

      const qty =
        entry.minQty +
        Math.floor(rng() * (entry.maxQty - entry.minQty + 1));

      // Determine quality variance for Material Attributes showcase
      const qRoll = rng();
      let qualityTier = 1;
      let bonusTraits;
      if (isOuterForest && qRoll > 0.90) {
        qualityTier = 3; // Langka
        bonusTraits = ['trait_padat', 'trait_ringan'];
      } else if (qRoll > (isOuterForest ? 0.68 : 0.84)) {
        qualityTier = 2; // Bagus
      }

      results.push(
        createMaterialInstance(entry.materialId, {
          quantity: qty,
          qualityTier,
          traits: bonusTraits,
        })
      );
    }
    return results;
  }
}
