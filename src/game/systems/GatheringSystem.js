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

  interactWithTarget(targetMeta, nowMs = Date.now()) {
    if (!targetMeta) return { ok: false, reason: 'NO_TARGET' };

    const chunk = this.state.world.activeChunks.get(targetMeta.chunkKey);
    if (!chunk) return { ok: false, reason: 'CHUNK_INACTIVE' };

    const propIndex = chunk.props.findIndex((pr) => pr.id === targetMeta.id);
    if (propIndex === -1) return { ok: false, reason: 'NODE_MISSING' };

    const node = chunk.props[propIndex];
    const def = getResourceNodeDef(node.kind);
    if (!def) return { ok: false, reason: 'UNKNOWN_NODE' };

    let toolUsed = null;
    let power = 1;

    if (def.requiredTool) {
      toolUsed = this.inventory.getBestToolForType(def.requiredTool);
      if (!toolUsed) {
        this.eventBus.emit('GATHER_REJECTED', {
          reason: 'NO_TOOL',
          requiredTool: def.requiredTool,
          node,
        });
        return { ok: false, reason: 'NO_TOOL' };
      }

      if (toolUsed.toolTier < def.hardnessTier) {
        this.eventBus.emit('GATHER_REJECTED', {
          reason: 'TOOL_TIER_LOW',
          requiredTier: def.hardnessTier,
          toolTier: toolUsed.toolTier,
          node,
        });
        return { ok: false, reason: 'TOOL_TIER_LOW' };
      }

      power = toolUsed.derivedStats?.toolPower || 15;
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
      actionType: def.actionType,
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
    const drops = this._rollDeterministicDrops(chunk, node, def);
    let totalOverflow = 0;
    const gainedSummary = [];

    for (let i = 0; i < drops.length; i += 1) {
      const matInst = drops[i];
      const res = this.inventory.addItem(matInst);
      totalOverflow += res.overflowQty;
      if (res.addedQty > 0) {
        gainedSummary.push({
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

  _rollDeterministicDrops(chunk, node, def) {
    let idHash = 0;
    for (let i = 0; i < node.id.length; i += 1) {
      idHash = (idHash * 31 + node.id.charCodeAt(i)) | 0;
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
