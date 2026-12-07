import test from 'node:test';
import assert from 'node:assert/strict';
import { createEquipmentInstance, createMaterialInstance } from '../src/game/core/AttributeUtils.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { SpatialGrid } from '../src/game/core/SpatialGrid.js';
import { getRecipeById } from '../src/game/data/recipes.js';
import { CraftingSystem } from '../src/game/systems/CraftingSystem.js';
import { EquipmentSystem } from '../src/game/systems/EquipmentSystem.js';
import { GatheringSystem } from '../src/game/systems/GatheringSystem.js';
import {
  calculateCraftPreview,
  computeInheritedAttributes,
  computeSlotEffectiveAttributes,
} from '../src/game/systems/InheritanceEngine.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';
import { WorldChunkSystem } from '../src/game/systems/WorldChunkSystem.js';

test('InheritanceEngine matches 4-Domain 2-stage cross-domain Worked Example deterministically', () => {
  // Tahap 1: Bijih Tembaga (Mineral & Logam) + Kayu Lunak (Kayu & Serat) -> Batangan Tembaga
  const smeltRecipe = getRecipeById('smelt_copper_ingot');
  const ore = createMaterialInstance('mat_copper_ore', {
    quantity: 2,
    qualityTier: 1,
    attributes: { kekerasan: 30, ketangguhan: 20, ketajaman: 15, kelenturan: 5, kemurnian: 25 },
  });
  const firewood = createMaterialInstance('mat_softwood', {
    quantity: 1,
    qualityTier: 1,
    attributes: { kekerasan: 10, ketangguhan: 10, ketajaman: 0, kelenturan: 15, kemurnian: 20 },
  });

  // Verifikasi atribut di luar domain dinolkan secara deterministik
  assert.equal(ore.attributeDomain, 'mineral_metal');
  assert.equal(ore.attributes.ketangguhan, 0);
  assert.equal(ore.attributes.kelenturan, 0);
  assert.equal(firewood.attributeDomain, 'wood_fiber');
  assert.equal(firewood.attributes.kekerasan, 0);
  assert.equal(firewood.attributes.kemurnian, 0);

  const stage1Preview = calculateCraftPreview(smeltRecipe, [
    { slotId: 'ore', selections: [{ item: ore, qty: 2 }] },
    { slotId: 'fuel', selections: [{ item: firewood, qty: 1 }] },
  ]);

  assert.equal(stage1Preview.isReady, true);
  assert.deepEqual(stage1Preview.attributes, {
    kekerasan: 31.5,
    ketangguhan: 0,
    ketajaman: 15.0,
    kelenturan: 0,
    kemurnian: 20.0,
  });

  // Tahap 2: Batangan Tembaga (Mineral & Logam) + 2x Kayu Keras (Kayu & Serat) -> Kapak Tembaga
  const axeRecipe = getRecipeById('craft_copper_axe');
  const copperIngot = createMaterialInstance('mat_copper_ingot', {
    quantity: 1,
    qualityTier: stage1Preview.qualityTier,
    attributes: stage1Preview.attributes,
    traits: stage1Preview.traits,
  });
  const hardwood = createMaterialInstance('mat_hardwood', {
    quantity: 2,
    qualityTier: 2,
    attributes: { kekerasan: 18, ketangguhan: 25, ketajaman: 5, kelenturan: 30, kemurnian: 18 },
  });

  const stage2Preview = calculateCraftPreview(axeRecipe, [
    { slotId: 'head', selections: [{ item: copperIngot, qty: 1 }] },
    { slotId: 'handle', selections: [{ item: hardwood, qty: 2 }] },
  ]);

  assert.equal(stage2Preview.isReady, true);
  assert.equal(stage2Preview.attributes.kekerasan, 23.63);
  assert.equal(stage2Preview.attributes.ketajaman, 12.75);
  assert.equal(stage2Preview.attributes.ketangguhan, 15.0);
  assert.equal(stage2Preview.attributes.kelenturan, 24.0);
  assert.equal(stage2Preview.attributes.kemurnian, 10.0);

  assert.equal(stage2Preview.derivedStats.damage, 27);
  assert.equal(stage2Preview.derivedStats.toolPower, 35);
  assert.equal(stage2Preview.derivedStats.maxDurability, 98);
  assert.equal(stage2Preview.derivedStats.attackSpeed, 1.1);
});

test('InheritanceEngine averages heterogeneous units within a slot, normalizes weights, and tie-breaks traits alphabetically', () => {
  // Multi-unit slot averaging (domain wood_fiber mempertahankan ketangguhan & kelenturan)
  const matA = createMaterialInstance('mat_softwood', {
    quantity: 1,
    attributes: { kekerasan: 10, ketangguhan: 20, ketajaman: 4, kelenturan: 20, kemurnian: 10 },
    traits: ['trait_ringan'],
    qualityTier: 2,
  });
  const matB = createMaterialInstance('mat_softwood', {
    quantity: 1,
    attributes: { kekerasan: 30, ketangguhan: 40, ketajaman: 8, kelenturan: 30, kemurnian: 20 },
    traits: ['trait_padat'],
    qualityTier: 2,
  });

  const { totalQty, effectiveAttributes } = computeSlotEffectiveAttributes([
    { item: matA, qty: 1 },
    { item: matB, qty: 1 },
  ]);
  assert.equal(totalQty, 2);
  assert.equal(effectiveAttributes.kekerasan, 0);
  assert.equal(effectiveAttributes.ketangguhan, 30);
  assert.equal(effectiveAttributes.kelenturan, 25);

  // Weight normalization (weights 2 and 2 -> 0.5 and 0.5) + zero-sum weight -> 0
  const syntheticRecipe = {
    id: 'test_norm',
    outputCategory: 'weapon',
    maxTraits: 1,
    baseAttributes: { kekerasan: 0, ketangguhan: 0, ketajaman: 0, kelenturan: 0, kemurnian: 0 },
    retentionAlpha: { kekerasan: 1, ketangguhan: 1, ketajaman: 1, kelenturan: 1, kemurnian: 1 },
    slots: [
      {
        slotId: 's1',
        roleWeight: 1.0,
        requiredQty: 1,
        weights: { kekerasan: 2, ketangguhan: 0, ketajaman: 1, kelenturan: 1, kemurnian: 1 },
      },
      {
        slotId: 's2',
        roleWeight: 1.0,
        requiredQty: 1,
        weights: { kekerasan: 2, ketangguhan: 0, ketajaman: 3, kelenturan: 1, kemurnian: 1 },
      },
    ],
  };

  const inherited = computeInheritedAttributes(syntheticRecipe, [
    { kekerasan: 10, ketangguhan: 50, ketajaman: 20, kelenturan: 10, kemurnian: 10 },
    { kekerasan: 30, ketangguhan: 50, ketajaman: 40, kelenturan: 30, kemurnian: 30 },
  ]);
  assert.equal(inherited.kekerasan, 20);
  assert.equal(inherited.ketangguhan, 0); // Sum of weights is 0
  assert.equal(inherited.ketajaman, 35); // 20*0.25 + 40*0.75 = 35

  // Trait tie-break: same roleWeight (1.0) & qualityTier (2), trait_padat < trait_ringan alphabetically
  const preview = calculateCraftPreview(syntheticRecipe, [
    { slotId: 's1', selections: [{ item: matA, qty: 1 }] },
    { slotId: 's2', selections: [{ item: matB, qty: 1 }] },
  ]);
  assert.deepEqual(preview.traits, ['trait_padat']);
});

test('CraftingSystem executes end-to-end 2-stage craft, station check, and attribute-aware ingot stacking', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const inv = new InventorySystem(state, bus);
  const craft = new CraftingSystem(state, inv, bus);

  // Add 4 copper ore, 2 softwood, 2 hardwood
  inv.addItem(createMaterialInstance('mat_copper_ore', { quantity: 4, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 2, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_hardwood', { quantity: 2, qualityTier: 2 }));

  // Outside base should block furnace
  state.player.zoneId = 'outland_woods';
  const blocked = craft.craft('smelt_copper_ingot');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'STATION_REQUIRED');

  // Inside base WITHOUT built furnace/workbench structures should still block station craft
  state.player.zoneId = 'homestead_base';
  assert.equal(craft.canCraftAtStation('furnace'), false);
  assert.equal(craft.canCraftAtStation('workbench'), false);
  assert.equal(craft.craft('smelt_copper_ingot').reason, 'STATION_REQUIRED');

  // Register built furnace and workbench in base.structures
  state.base.structures.set('str_furnace_1', {
    structureId: 'str_furnace_1',
    buildingId: 'bld_campfire_station',
  });
  state.base.structures.set('str_workbench_1', {
    structureId: 'str_workbench_1',
    buildingId: 'bld_workbench_station',
  });

  // Manual preview (autoFill = false) must not double-allocate same stack across 2 slots
  const singleWood = inv.getBagItems().find((it) => it.templateId === 'mat_softwood');
  const dupPreview = craft.getRecipePreview(
    'craft_wood_club',
    {
      head: [{ instanceId: singleWood.instanceId, qty: 2 }],
      handle: [{ instanceId: singleWood.instanceId, qty: 2 }],
    },
    false
  );
  assert.equal(dupPreview.isReady, false);

  // Inside base with stations built succeeds twice and stacks identical smelted ingots into 1 slot
  const smelt1 = craft.craft('smelt_copper_ingot');
  const smelt2 = craft.craft('smelt_copper_ingot');
  assert.equal(smelt1.ok, true);
  assert.equal(smelt2.ok, true);

  const ingotStacks = inv.getBagItems().filter((it) => it.templateId === 'mat_copper_ingot');
  assert.equal(ingotStacks.length, 1);
  assert.equal(ingotStacks[0].quantity, 2);

  // Stage 2: Craft Kapak Tembaga using smelted ingot (mineral_metal) + hardwood (wood_fiber)
  const axeRes = craft.craft('craft_copper_axe');
  assert.equal(axeRes.ok, true);
  assert.equal(axeRes.craftedItem.templateId, 'tool_copper_axe');
  assert.equal(axeRes.craftedItem.derivedStats.toolPower, 35);
  assert.ok(axeRes.craftedItem.attributes.kekerasan > 0);
  assert.ok(axeRes.craftedItem.attributes.ketangguhan > 0);
  assert.ok(axeRes.craftedItem.attributes.kelenturan > 0);
  assert.equal(ingotStacks[0].quantity, 1); // 1 ingot consumed
});

test('EquipmentSystem handles Smart Tool priority, slot swapping at full bag, derived stats, and backpack capacity guard', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const grid = new SpatialGrid(128);
  const world = new WorldChunkSystem(state, grid, bus);
  const inv = new InventorySystem(state, bus);
  const equip = new EquipmentSystem(state, inv, bus);
  const gather = new GatheringSystem(state, grid, inv, world, bus);

  world.syncActiveWindow(true);
  const baseChunk = state.world.activeChunks.get('2_2');
  const hardwood = world._buildProp('2_2', 'eq_test_hw', 'tree_hardwood', 2400, 2400);
  baseChunk.props.push(hardwood);
  grid.insert(hardwood);

  const stoneAxe = createEquipmentInstance('tool_stone_axe');
  const copperAxe = createEquipmentInstance('tool_copper_axe');
  const tunic = createEquipmentInstance('arm_fiber_tunic', {
    derivedStats: { defense: 14, bonusMaxHp: 15, moveSpeedBonusPct: 5.0, maxDurability: 110 },
  });
  const backpack = createEquipmentInstance('gear_small_backpack', {
    derivedStats: { defense: 2, bonusMaxHp: 0, moveSpeedBonusPct: 0, maxDurability: 120, extraSlots: 6 },
  });

  inv.addItem(stoneAxe);
  inv.addItem(copperAxe);
  inv.addItem(tunic);
  inv.addItem(backpack);

  // Equip Stone Axe first, then swap with Copper Axe even if bag is artificially at capacity
  assert.equal(equip.equipItem(stoneAxe.instanceId).ok, true);
  assert.equal(gather.interactWithTarget(hardwood).reason, 'TOOL_TIER_LOW');

  state.inventory.capacity = inv.getUsedSlotCount(); // bag full
  const swapRes = equip.equipItem(copperAxe.instanceId);
  assert.equal(swapRes.ok, true);
  assert.equal(state.player.equipment.tool_axe, copperAxe.instanceId);
  assert.equal(stoneAxe.containerId, 'player_bag');

  // Now Copper Axe (Tier 2) in Smart Tool Slot chops Hardwood successfully
  const chopRes = gather.interactWithTarget(hardwood);
  assert.equal(chopRes.ok, true);

  // Equip tunic & backpack and verify derivedStats
  state.inventory.capacity = 20;
  equip.equipItem(tunic.instanceId);
  equip.equipItem(backpack.instanceId);

  assert.equal(state.player.derivedStats.defense, 16);
  assert.equal(state.player.maxHp, 115);
  assert.equal(state.player.derivedStats.moveSpeedMultiplier, 1.05);
  assert.equal(state.inventory.capacity, 26);

  // Fill bag past 20 slots -> unequipping backpack must be blocked safely
  for (let i = 0; i < 20; i += 1) {
    if (inv.getUsedSlotCount() >= 22) break;
    inv.addItem(createMaterialInstance('mat_stone', { quantity: 1, qualityTier: (i % 3) + 1 }));
    // Force unique slots by varying kekerasan slightly if needed
    const last = inv.getBagItems()[inv.getBagItems().length - 1];
    last.signatureHash += `_${i}`;
  }
  const blockedUnequip = equip.unequipSlot('backpack');
  assert.equal(blockedUnequip.ok, false);
  assert.equal(blockedUnequip.reason, 'BAG_FULL');
});

test('Tahap 2B: 4-stage intermediate crafting chain (prep_table -> furnace 3-slot -> workbench) & cross-domain stats', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const inv = new InventorySystem(state, bus);
  const craft = new CraftingSystem(state, inv, bus);

  // Bahan mentah lintas 4 domain untuk seluruh rantai 4 tahap
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 4, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_resin', { quantity: 2, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_fiber', { quantity: 4, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_hide', { quantity: 4, qualityTier: 2 }));
  inv.addItem(createMaterialInstance('mat_herb', { quantity: 2, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_iron_ore', { quantity: 4, qualityTier: 2 }));
  inv.addItem(createMaterialInstance('mat_coal', { quantity: 4, qualityTier: 2 }));
  inv.addItem(createMaterialInstance('mat_stone', { quantity: 2, qualityTier: 1 }));

  state.player.zoneId = 'homestead_base';

  // Tanpa bld_workbench_prep, resep prep_table harus terblokir
  assert.equal(craft.canCraftAtStation('prep_table'), false);
  const blockedPrep = craft.craft('craft_treated_plank');
  assert.equal(blockedPrep.ok, false);
  assert.equal(blockedPrep.reason, 'STATION_REQUIRED');

  // Bangun Meja Pengolahan, Tungku, dan Meja Kerja di Kamp
  state.base.structures.set('str_prep_1', {
    structureId: 'str_prep_1',
    buildingId: 'bld_workbench_prep',
  });
  state.base.structures.set('str_furnace_1', {
    structureId: 'str_furnace_1',
    buildingId: 'bld_campfire_station',
  });
  state.base.structures.set('str_workbench_1', {
    structureId: 'str_workbench_1',
    buildingId: 'bld_workbench_station',
  });
  assert.equal(craft.canCraftAtStation('prep_table'), true);

  // Tahap 1 (Meja Pengolahan): Kayu + Getah -> Papan Kayu Olahan (mewarisi trait_lentur)
  const resinItem = inv.getBagItems().find((it) => it.templateId === 'mat_resin');
  const plankRes = craft.craft('craft_treated_plank', {
    coating: [{ instanceId: resinItem.instanceId, qty: 1 }],
  });
  assert.equal(plankRes.ok, true);
  assert.equal(plankRes.craftedItem.templateId, 'mat_treated_plank');
  assert.equal(plankRes.craftedItem.attributeDomain, 'wood_fiber');
  assert.equal(plankRes.craftedItem.quantity, 2);
  assert.deepEqual(plankRes.craftedItem.traits, ['trait_lentur']);

  // Tahap 2 (Meja Pengolahan): Papan Kayu Olahan + Serat -> Gagang Diperkuat (evolusi trait_swift_strike)
  const fiberItem = inv.getBagItems().find((it) => it.templateId === 'mat_fiber');
  const handleRes = craft.craft('craft_reinforced_handle', {
    wrap: [{ instanceId: fiberItem.instanceId, qty: 1 }],
  });
  assert.equal(handleRes.ok, true);
  assert.equal(handleRes.craftedItem.templateId, 'mat_reinforced_handle');
  assert.equal(handleRes.craftedItem.attributeDomain, 'wood_fiber');
  assert.deepEqual(handleRes.craftedItem.traits, ['trait_swift_strike']);

  // Tahap 1b (Meja Pengolahan): Kulit Mentah + Herbal -> Kulit Samak (domain animal_part, evolusi trait_vital_essence)
  const herbItem = inv.getBagItems().find((it) => it.templateId === 'mat_herb');
  const leatherRes = craft.craft('craft_cured_leather', {
    tanning: [{ instanceId: herbItem.instanceId, qty: 1 }],
  });
  assert.equal(leatherRes.ok, true);
  assert.equal(leatherRes.craftedItem.templateId, 'mat_cured_leather');
  assert.equal(leatherRes.craftedItem.attributeDomain, 'animal_part');
  assert.deepEqual(leatherRes.craftedItem.traits, ['trait_vital_essence']);

  // Tahap 1c (Tungku): Bijih Besi (tajam) + Batu Bara (padat) -> Batangan Besi (evolusi trait_armor_piercer)
  const ironRes1 = craft.craft('smelt_iron_ingot');
  const ironRes2 = craft.craft('smelt_iron_ingot');
  assert.equal(ironRes1.ok, true);
  assert.equal(ironRes2.ok, true);
  assert.deepEqual(ironRes1.craftedItem.traits, ['trait_armor_piercer']);

  // Tahap 2c (Tungku 3-Slot): 2x Batangan Besi + 1x Batu Bara + 1x Fluks Batu -> Batangan Baja
  const steelRes1 = craft.craft('smelt_steel_ingot');
  assert.equal(steelRes1.ok, true);
  assert.equal(steelRes1.craftedItem.templateId, 'mat_steel_ingot');
  assert.equal(steelRes1.craftedItem.attributeDomain, 'mineral_metal');
  assert.ok(steelRes1.craftedItem.traits.includes('trait_armor_piercer'));

  // Tambah 1 Batangan Baja identik untuk tahap penempaan akhir
  inv.addItem(
    createMaterialInstance('mat_steel_ingot', {
      quantity: 1,
      qualityTier: steelRes1.craftedItem.qualityTier,
      attributes: steelRes1.craftedItem.attributes,
      traits: steelRes1.craftedItem.traits,
    })
  );

  // Tahap 3/4 (Meja Kerja): 2x Batangan Baja + Gagang Diperkuat + Kulit Samak -> Bilah Baja Tempa
  const bladeRes = craft.craft('craft_steel_blade');
  assert.equal(bladeRes.ok, true);
  const blade = bladeRes.craftedItem;
  assert.equal(blade.templateId, 'wpn_steel_blade');
  assert.ok(blade.attributes.kekerasan > 0);
  assert.ok(blade.attributes.ketajaman > 0);
  assert.ok(blade.attributes.ketangguhan > 0);
  assert.ok(blade.attributes.kelenturan > 0);
  assert.ok(blade.attributes.kemurnian > 0);
  assert.ok(blade.derivedStats.damage >= 55);
  assert.ok(blade.traits.includes('trait_armor_piercer'));
  assert.ok(blade.traits.includes('trait_swift_strike'));

  // Uji juga resep Rompi Kulit Samak dengan 3x hasil Kulit Samak + sisa Papan/Serat
  inv.addItem(createMaterialInstance('mat_hide', { quantity: 6, qualityTier: 2 }));
  inv.addItem(createMaterialInstance('mat_herb', { quantity: 3, qualityTier: 1 }));
  const herbRef = inv.getBagItems().find((it) => it.templateId === 'mat_herb');
  for (let i = 0; i < 3; i += 1) {
    assert.equal(
      craft.craft('craft_cured_leather', { tanning: [{ instanceId: herbRef.instanceId, qty: 1 }] }).ok,
      true
    );
  }
  const vestRes = craft.craft('craft_cured_leather_vest');
  assert.equal(vestRes.ok, true);
  assert.equal(vestRes.craftedItem.templateId, 'arm_cured_leather_vest');
  assert.ok(vestRes.craftedItem.derivedStats.defense >= 20);
  assert.ok(vestRes.craftedItem.traits.includes('trait_vital_essence'));
});

test('Tahap 2B: Deterministic Trait Evolution replaces base pairs and respects category compatibility', () => {
  const steelBladeRecipe = getRecipeById('craft_steel_blade');

  const sharpDenseIngot = createMaterialInstance('mat_steel_ingot', {
    quantity: 2,
    qualityTier: 2,
    traits: ['trait_tajam', 'trait_padat'],
  });
  const lightFlexHandle = createMaterialInstance('mat_reinforced_handle', {
    quantity: 1,
    qualityTier: 2,
    traits: ['trait_ringan', 'trait_lentur'],
  });
  const pureLeather = createMaterialInstance('mat_cured_leather', {
    quantity: 1,
    qualityTier: 2,
    traits: ['trait_murni'],
  });

  const preview = calculateCraftPreview(steelBladeRecipe, [
    { slotId: 'blade', selections: [{ item: sharpDenseIngot, qty: 2 }] },
    { slotId: 'handle', selections: [{ item: lightFlexHandle, qty: 1 }] },
    { slotId: 'grip', selections: [{ item: pureLeather, qty: 1 }] },
  ]);

  // Kedua pasangan trait dasar harus berevolusi dan menggantikan trait dasar asalnya
  assert.deepEqual(preview.traits, ['trait_armor_piercer', 'trait_swift_strike']);

  // Uji evolusi Mata Bergigi Tajam (trait_bergerigi + trait_tajam -> trait_serrated_edge)
  const copperSwordRecipe = getRecipeById('craft_copper_sword');
  const jaggedBlade = createMaterialInstance('mat_copper_ingot', {
    quantity: 2,
    qualityTier: 2,
    traits: ['trait_bergerigi'],
  });
  const sharpWood = createMaterialInstance('mat_hardwood', {
    quantity: 1,
    qualityTier: 2,
    traits: ['trait_tajam'],
  });
  const normalFiber = createMaterialInstance('mat_fiber', {
    quantity: 1,
    qualityTier: 1,
    traits: [],
  });
  const swordPreview = calculateCraftPreview(copperSwordRecipe, [
    { slotId: 'blade', selections: [{ item: jaggedBlade, qty: 2 }] },
    { slotId: 'hilt', selections: [{ item: sharpWood, qty: 1 }] },
    { slotId: 'wrap', selections: [{ item: normalFiber, qty: 1 }] },
  ]);
  assert.deepEqual(swordPreview.traits, ['trait_serrated_edge']);

  // Pastikan trait evolusi khusus armor/consumable (trait_vital_essence) tidak lolos ke resep senjata
  const denseIngot = createMaterialInstance('mat_copper_ingot', {
    quantity: 2,
    qualityTier: 3,
    traits: ['trait_padat'],
  });
  const pureWood = createMaterialInstance('mat_hardwood', {
    quantity: 1,
    qualityTier: 2,
    traits: ['trait_murni'],
  });
  const weaponNoVital = calculateCraftPreview(copperSwordRecipe, [
    { slotId: 'blade', selections: [{ item: denseIngot, qty: 2 }] },
    { slotId: 'hilt', selections: [{ item: pureWood, qty: 1 }] },
    { slotId: 'wrap', selections: [{ item: normalFiber, qty: 1 }] },
  ]);
  assert.equal(weaponNoVital.traits.includes('trait_vital_essence'), false);
  assert.deepEqual(weaponNoVital.traits, ['trait_padat']);
});

