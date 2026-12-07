export const TRAITS_DATA = Object.freeze({
  trait_padat: {
    id: 'trait_padat',
    nameId: 'Padat',
    descriptionId: 'Meningkatkan daya tahan maksimal peralatan yang ditempa.',
    compatibleCategories: ['weapon', 'tool', 'armor', 'intermediate'],
    effectType: 'durability_bonus_pct',
    effectValue: 0.15,
  },
  trait_bergerigi: {
    id: 'trait_bergerigi',
    nameId: 'Bergerigi',
    descriptionId: 'Memberi peluang pendarahan saat serangan mengenai target.',
    compatibleCategories: ['weapon', 'tool', 'intermediate'],
    effectType: 'bleed_chance',
    effectValue: 0.15,
  },
  trait_ringan: {
    id: 'trait_ringan',
    nameId: 'Ringan',
    descriptionId: 'Mempercepat ayunan serangan dan mengurangi beban gerak.',
    compatibleCategories: ['weapon', 'tool', 'armor', 'intermediate'],
    effectType: 'speed_bonus_pct',
    effectValue: 0.1,
  },
  trait_murni: {
    id: 'trait_murni',
    nameId: 'Murni',
    descriptionId: 'Memperkuat khasiat penyembuhan dan durasi Status Kenyang.',
    compatibleCategories: ['consumable', 'intermediate'],
    effectType: 'potency_bonus_pct',
    effectValue: 0.2,
  },
});

export function getTraitById(traitId) {
  return TRAITS_DATA[traitId] || null;
}
