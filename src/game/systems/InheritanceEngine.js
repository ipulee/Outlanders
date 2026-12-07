import { ATTRIBUTE_KEYS, normalizeAttributes } from '../core/AttributeUtils.js';
import { clamp, round2 } from '../core/MathUtils.js';
import { getItemTemplateById } from '../data/items.js';
import { getMaterialById } from '../data/materials.js';
import { TRAIT_EVOLUTIONS, getTraitById } from '../data/traits.js';

export function isItemEligibleForSlot(item, slotDef) {
  if (!item || !slotDef) return false;
  if (item.itemType !== 'material' && item.itemType !== 'consumable') return false;
  if ((item.quantity || 0) <= 0) return false;

  const cats = slotDef.acceptedCategories || [];
  const tags = slotDef.acceptedTags || [];

  if (cats.length > 0 && !cats.includes(item.category)) {
    return false;
  }

  if (tags.length > 0) {
    const itemTags = item.tags || [];
    let hasTag = false;
    for (let i = 0; i < tags.length; i += 1) {
      if (itemTags.includes(tags[i])) {
        hasTag = true;
        break;
      }
    }
    if (!hasTag) return false;
  }

  return true;
}

/**
 * Langkah 1: Hitung atribut efektif per slot (rata-rata tertimbang seluruh unit di slot)
 * selections: Array<{ item, qty }>
 */
export function computeSlotEffectiveAttributes(selections) {
  let totalQty = 0;
  const sums = {
    kekerasan: 0,
    ketangguhan: 0,
    ketajaman: 0,
    kelenturan: 0,
    kemurnian: 0,
  };

  for (let i = 0; i < selections.length; i += 1) {
    const sel = selections[i];
    const qty = Math.max(0, Math.floor(sel.qty || 0));
    if (qty <= 0 || !sel.item) continue;
    const attrs = sel.item.attributes || {};
    totalQty += qty;
    for (let k = 0; k < ATTRIBUTE_KEYS.length; k += 1) {
      const key = ATTRIBUTE_KEYS[k];
      sums[key] += (Number(attrs[key]) || 0) * qty;
    }
  }

  if (totalQty <= 0) {
    return {
      totalQty: 0,
      effectiveAttributes: normalizeAttributes({}),
    };
  }

  const effectiveAttributes = {};
  for (let k = 0; k < ATTRIBUTE_KEYS.length; k += 1) {
    const key = ATTRIBUTE_KEYS[k];
    effectiveAttributes[key] = sums[key] / totalQty;
  }

  return {
    totalQty,
    effectiveAttributes,
  };
}

/**
 * Langkah 2 & 3: Kontribusi tertimbang antar-slot + normalisasi bobot + retensi + Craftsmanship
 */
export function computeInheritedAttributes(recipe, slotEffectiveList, craftLevel = 0) {
  const craftFactor = 1.0 + 0.01 * Math.max(0, craftLevel || 0);
  const output = {};

  for (let k = 0; k < ATTRIBUTE_KEYS.length; k += 1) {
    const attrKey = ATTRIBUTE_KEYS[k];

    let weightSum = 0;
    for (let s = 0; s < recipe.slots.length; s += 1) {
      const w = Math.max(0, Number(recipe.slots[s].weights?.[attrKey]) || 0);
      weightSum += w;
    }

    let inheritedContribution = 0;
    if (weightSum > 0) {
      for (let s = 0; s < recipe.slots.length; s += 1) {
        const w = Math.max(0, Number(recipe.slots[s].weights?.[attrKey]) || 0);
        const normalizedWeight = w / weightSum;
        const slotAttr = slotEffectiveList[s]?.[attrKey] || 0;
        inheritedContribution += slotAttr * normalizedWeight;
      }
    }

    const baseVal = Number(recipe.baseAttributes?.[attrKey]) || 0;
    const alpha =
      typeof recipe.retentionAlpha?.[attrKey] === 'number'
        ? recipe.retentionAlpha[attrKey]
        : 1.0;

    const rawOutput = baseVal + inheritedContribution * alpha * craftFactor;
    output[attrKey] = clamp(round2(rawOutput), 0, 100);
  }

  return output;
}

/**
 * Langkah 4: Pewarisan & Evolusi trait deterministik berdasarkan (W_peran * TierMaterial),
 * mencocokkan kombinasi trait terhadap TRAIT_EVOLUTIONS, tie-break alfabetis
 */
export function computeInheritedTraits(recipe, resolvedSlots) {
  const maxTraits = typeof recipe.maxTraits === 'number' ? recipe.maxTraits : 1;
  if (maxTraits <= 0) return [];

  const rawScoreMap = new Map();
  const compatibleScoreMap = new Map();

  for (let s = 0; s < recipe.slots.length; s += 1) {
    const slotDef = recipe.slots[s];
    const roleWeight = Number(slotDef.roleWeight) || 0.5;
    const selections = resolvedSlots[s]?.selections || [];

    for (let i = 0; i < selections.length; i += 1) {
      const sel = selections[i];
      if (!sel.item || sel.qty <= 0) continue;
      const tier = sel.item.qualityTier || 1;
      const traits = sel.item.traits || [];

      for (let t = 0; t < traits.length; t += 1) {
        const traitId = traits[t];
        const traitDef = getTraitById(traitId);
        if (!traitDef) continue;

        const score = roleWeight * tier;
        const prevRaw = rawScoreMap.get(traitId);
        if (prevRaw === undefined || score > prevRaw) {
          rawScoreMap.set(traitId, score);
        }

        if (traitDef.compatibleCategories.includes(recipe.outputCategory)) {
          const prevCompat = compatibleScoreMap.get(traitId);
          if (prevCompat === undefined || score > prevCompat) {
            compatibleScoreMap.set(traitId, score);
          }
        }
      }
    }
  }

  // Evaluasi kombinasi evolusi trait dari seluruh bahan yang masuk
  const matchedEvolutions = [];
  for (let e = 0; e < TRAIT_EVOLUTIONS.length; e += 1) {
    const evo = TRAIT_EVOLUTIONS[e];
    const resultDef = getTraitById(evo.resultTraitId);
    if (!resultDef || !resultDef.compatibleCategories.includes(recipe.outputCategory)) {
      continue;
    }

    let allPresent = true;
    let combinedScore = evo.priorityBonus ?? 1.5;
    for (let r = 0; r < evo.requires.length; r += 1) {
      const reqId = evo.requires[r];
      const reqScore = rawScoreMap.get(reqId);
      if (reqScore === undefined) {
        allPresent = false;
        break;
      }
      combinedScore += reqScore;
    }

    if (allPresent) {
      matchedEvolutions.push({
        evo,
        resultTraitId: evo.resultTraitId,
        score: combinedScore,
      });
    }
  }

  matchedEvolutions.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.resultTraitId.localeCompare(b.resultTraitId);
  });

  const finalScoreMap = new Map(compatibleScoreMap);
  const consumedBaseTraits = new Set();

  for (let m = 0; m < matchedEvolutions.length; m += 1) {
    const match = matchedEvolutions[m];
    const alreadyConsumed = match.evo.requires.some((reqId) => consumedBaseTraits.has(reqId));
    if (alreadyConsumed) continue;

    for (let r = 0; r < match.evo.requires.length; r += 1) {
      const reqId = match.evo.requires[r];
      consumedBaseTraits.add(reqId);
      finalScoreMap.delete(reqId);
    }

    const prevEvolved = finalScoreMap.get(match.resultTraitId) || 0;
    if (match.score > prevEvolved) {
      finalScoreMap.set(match.resultTraitId, match.score);
    }
  }

  const ranked = Array.from(finalScoreMap.entries()).map(([traitId, score]) => ({
    traitId,
    score,
  }));

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.traitId.localeCompare(b.traitId);
  });

  return ranked.slice(0, maxTraits).map((entry) => entry.traitId);
}

/**
 * Langkah 5: Mapping atribut warisan menjadi statistik gameplay item
 */
export function deriveItemGameplayStats(outputCategory, templateDef, outputAttrs) {
  const base = templateDef?.baseStats || {};
  const attrs = normalizeAttributes(outputAttrs);

  if (outputCategory === 'weapon' || outputCategory === 'tool') {
    const damage = Math.round(
      (base.damage || 0) + attrs.kekerasan * 0.40 + attrs.ketajaman * 0.60
    );
    const toolPower =
      outputCategory === 'tool'
        ? Math.round((base.toolPower || 0) + attrs.kekerasan * 0.70 + attrs.ketajaman * 0.30)
        : 0;
    const maxDurability = Math.round(
      (base.durability || 80) * (1 + attrs.ketangguhan * 0.015)
    );
    const attackSpeed = round2((base.attackSpeed || 1.0) * (1 + attrs.kelenturan * 0.004));
    const critChancePct = clamp(
      round2((base.critChancePct || 0) + attrs.ketajaman * 0.15),
      0,
      60
    );

    const stats = {
      damage,
      toolPower,
      maxDurability,
      attackSpeed,
      critChancePct,
    };
    if (typeof base.rangePx === 'number') {
      stats.rangePx = base.rangePx;
    }
    return stats;
  }

  if (outputCategory === 'armor' || templateDef?.category === 'backpack') {
    const defense = Math.round(
      (base.defense || 0) + attrs.kekerasan * 0.50 + attrs.ketangguhan * 0.30
    );
    const bonusMaxHp = Math.round(attrs.ketangguhan * 0.50 + attrs.kemurnian * 0.25);
    const moveSpeedBonusPct = round2(attrs.kelenturan * 0.15);
    const maxDurability = Math.round(
      (base.durability || 80) * (1 + attrs.ketangguhan * 0.015)
    );

    const stats = {
      defense,
      bonusMaxHp,
      moveSpeedBonusPct,
      maxDurability,
    };
    if (typeof base.extraSlots === 'number') {
      stats.extraSlots = base.extraSlots;
    }
    return stats;
  }

  if (outputCategory === 'consumable') {
    const healHp = Math.round((base.healHp || 0) * (1 + attrs.kemurnian * 0.01));
    const wellFedDurationSec = Math.round(
      (base.wellFedDurationSec || 0) * (1 + attrs.kemurnian * 0.008)
    );
    return {
      healHp,
      wellFedDurationSec,
    };
  }

  return {};
}

export function computeOutputQualityTier(resolvedSlots) {
  let weightedTierSum = 0;
  let totalQty = 0;
  for (let s = 0; s < resolvedSlots.length; s += 1) {
    const selections = resolvedSlots[s]?.selections || [];
    for (let i = 0; i < selections.length; i += 1) {
      const sel = selections[i];
      if (!sel.item || sel.qty <= 0) continue;
      weightedTierSum += (sel.item.qualityTier || 1) * sel.qty;
      totalQty += sel.qty;
    }
  }
  if (totalQty <= 0) return 1;
  const avg = weightedTierSum / totalQty;
  if (avg >= 2.4) return 3;
  if (avg >= 1.5) return 2;
  return 1;
}

/**
 * Fungsi murni utama untuk Preview UI & Eksekusi Crafting
 * slotAssignments: Array<{ slotId, selections: Array<{ item, qty }> }>
 */
export function calculateCraftPreview(recipe, slotAssignments = [], playerContext = {}) {
  const resolvedSlots = recipe.slots.map((slotDef, idx) => {
    const match =
      slotAssignments.find((a) => a.slotId === slotDef.slotId) || slotAssignments[idx];
    const selections = (match?.selections || []).filter(
      (sel) => sel && sel.item && sel.qty > 0
    );
    const { totalQty, effectiveAttributes } = computeSlotEffectiveAttributes(selections);
    const isComplete = totalQty === slotDef.requiredQty;

    return {
      slotId: slotDef.slotId,
      requiredQty: slotDef.requiredQty,
      assignedQty: totalQty,
      isComplete,
      selections,
      effectiveAttributes,
    };
  });

  const isReady = resolvedSlots.every((s) => s.isComplete);
  const slotEffectiveList = resolvedSlots.map((s) => s.effectiveAttributes);
  const craftLevel = playerContext.craftLevel || 0;

  const attributes = computeInheritedAttributes(recipe, slotEffectiveList, craftLevel);
  const traits = computeInheritedTraits(recipe, resolvedSlots);
  const qualityTier = computeOutputQualityTier(resolvedSlots);

  const templateDef =
    recipe.outputType === 'material'
      ? getMaterialById(recipe.outputTemplateId)
      : getItemTemplateById(recipe.outputTemplateId);

  const derivedStats = deriveItemGameplayStats(
    recipe.outputCategory,
    templateDef,
    attributes
  );

  return {
    recipeId: recipe.id,
    isReady,
    resolvedSlots,
    attributes,
    traits,
    qualityTier,
    derivedStats,
    templateDef,
  };
}
