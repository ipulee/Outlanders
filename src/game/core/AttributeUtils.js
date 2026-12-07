import { clamp, round2 } from './MathUtils.js';
import { getItemTemplateById } from '../data/items.js';
import { QUALITY_TIERS, getMaterialById } from '../data/materials.js';

export const ATTRIBUTE_KEYS = Object.freeze([
  'kekerasan',
  'ketangguhan',
  'ketajaman',
  'kelenturan',
  'kemurnian',
]);

let instanceSeq = 0;

export function generateInstanceId(prefix = 'inst') {
  instanceSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${instanceSeq}`;
}

export function normalizeAttributes(rawAttrs = {}) {
  return {
    kekerasan: clamp(round2(Number(rawAttrs.kekerasan) || 0), 0, 100),
    ketangguhan: clamp(round2(Number(rawAttrs.ketangguhan) || 0), 0, 100),
    ketajaman: clamp(round2(Number(rawAttrs.ketajaman) || 0), 0, 100),
    kelenturan: clamp(round2(Number(rawAttrs.kelenturan) || 0), 0, 100),
    kemurnian: clamp(round2(Number(rawAttrs.kemurnian) || 0), 0, 100),
  };
}

export function computeAttributeSignatureHash(templateId, attributes, traits = [], qualityTier = 1) {
  const attrs = normalizeAttributes(attributes);
  const attrPart = ATTRIBUTE_KEYS.map((k) => attrs[k].toFixed(2)).join(',');
  const traitPart = [...traits].sort().join(',');
  return `${templateId}|q${qualityTier}|${attrPart}|${traitPart}`;
}

export function createMaterialInstance(materialId, options = {}) {
  const def = getMaterialById(materialId);
  if (!def) {
    throw new Error(`Material tidak ditemukan: ${materialId}`);
  }

  const qualityTier = options.qualityTier || def.qualityTier || 1;
  const tierInfo = QUALITY_TIERS[qualityTier] || QUALITY_TIERS[1];
  const mult = options.attributeMultiplier ?? tierInfo.multiplier;

  const base = def.baseAttributes;
  const attributes = normalizeAttributes(
    options.attributes || {
      kekerasan: base.kekerasan * mult,
      ketangguhan: base.ketangguhan * mult,
      ketajaman: base.ketajaman * mult,
      kelenturan: base.kelenturan * mult,
      kemurnian: base.kemurnian * mult,
    }
  );

  const traits = Array.isArray(options.traits)
    ? [...new Set(options.traits)].sort()
    : [...(def.defaultTraits || [])].sort();

  const quantity = Math.max(1, Math.floor(options.quantity || 1));

  return {
    instanceId: options.instanceId || generateInstanceId('mat'),
    containerId: options.containerId || 'player_bag',
    slotIndex: typeof options.slotIndex === 'number' ? options.slotIndex : -1,
    templateId: def.id,
    nameId: def.nameId,
    descriptionId: def.descriptionId,
    itemType: def.category === 'consumable' ? 'consumable' : 'material',
    category: def.category,
    tags: [...def.tags],
    qualityTier,
    quantity,
    stackMax: def.stackMax,
    durability: null,
    maxDurability: null,
    attributes,
    traits,
    consumableStats: def.consumableStats ? { ...def.consumableStats } : null,
    iconKey: def.iconKey,
    signatureHash: computeAttributeSignatureHash(def.id, attributes, traits, qualityTier),
  };
}

export function createEquipmentInstance(templateId, options = {}) {
  const def = getItemTemplateById(templateId);
  if (!def) {
    throw new Error(`Template item tidak ditemukan: ${templateId}`);
  }

  const qualityTier = options.qualityTier || 1;
  const attributes = normalizeAttributes(options.attributes || def.defaultAttributes);
  const traits = Array.isArray(options.traits) ? [...new Set(options.traits)].sort() : [];
  const maxDurability = options.maxDurability || def.baseStats.durability;
  const durability =
    typeof options.durability === 'number' ? options.durability : maxDurability;

  return {
    instanceId: options.instanceId || generateInstanceId('eq'),
    containerId: options.containerId || 'player_bag',
    slotIndex: typeof options.slotIndex === 'number' ? options.slotIndex : -1,
    templateId: def.id,
    nameId: def.nameId,
    descriptionId: def.descriptionId,
    itemType: 'equipment',
    category: def.category,
    toolType: def.toolType || null,
    toolTier: def.toolTier || 0,
    equipSlot: def.equipSlot || null,
    qualityTier,
    quantity: 1,
    stackMax: 1,
    durability,
    maxDurability,
    attributes,
    traits,
    derivedStats: options.derivedStats ? { ...options.derivedStats } : { ...def.baseStats },
    iconKey: def.iconKey,
    signatureHash: computeAttributeSignatureHash(def.id, attributes, traits, qualityTier),
  };
}
