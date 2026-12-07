import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTRIBUTE_KEYS,
  MATERIAL_DOMAINS,
  computeAttributeSignatureHash,
  createEquipmentInstance,
  createMaterialInstance,
  getActiveAttributeKeys,
} from '../src/game/core/AttributeUtils.js';
import { EventBus } from '../src/game/core/EventBus.js';
import { createInitialGameState } from '../src/game/core/GameState.js';
import { MATERIALS_DATA } from '../src/game/data/materials.js';
import { hydrateInventoryItems } from '../src/game/persistence/Serializers.js';
import { InventorySystem } from '../src/game/systems/InventorySystem.js';

test('computeAttributeSignatureHash produces deterministic attribute-aware hashes', () => {
  const hashA = computeAttributeSignatureHash(
    'mat_softwood',
    { kekerasan: 14, ketangguhan: 20, ketajaman: 4, kelenturan: 28, kemurnian: 15 },
    ['trait_ringan', 'trait_padat'],
    1
  );
  const hashB = computeAttributeSignatureHash(
    'mat_softwood',
    { kekerasan: 14.0, ketangguhan: 20.0, ketajaman: 4.0, kelenturan: 28.0, kemurnian: 15.0 },
    ['trait_padat', 'trait_ringan'],
    1
  );
  assert.equal(hashA, hashB);
});

test('4 Material Domains assign valid activeAttributes and zero inactive attributes deterministically', () => {
  assert.deepEqual(MATERIAL_DOMAINS.mineral_metal.activeAttributes, ['kekerasan', 'ketajaman', 'kemurnian']);
  assert.deepEqual(MATERIAL_DOMAINS.wood_fiber.activeAttributes, ['kelenturan', 'ketangguhan']);
  assert.deepEqual(MATERIAL_DOMAINS.animal_part.activeAttributes, ['ketangguhan', 'ketajaman', 'kelenturan']);
  assert.deepEqual(MATERIAL_DOMAINS.flora_food.activeAttributes, ['kemurnian', 'kelenturan']);

  for (const matDef of Object.values(MATERIALS_DATA)) {
    const domain = MATERIAL_DOMAINS[matDef.attributeDomain];
    assert.ok(domain, `Material ${matDef.id} must map to a valid MATERIAL_DOMAINS key`);
    assert.deepEqual(matDef.activeAttributes, domain.activeAttributes);

    const inst = createMaterialInstance(matDef.id, { quantity: 1 });
    assert.equal(inst.attributeDomain, matDef.attributeDomain);
    assert.deepEqual(inst.activeAttributes, domain.activeAttributes);
    assert.deepEqual(getActiveAttributeKeys(inst), domain.activeAttributes);

    for (const key of ATTRIBUTE_KEYS) {
      if (!domain.activeAttributes.includes(key)) {
        assert.equal(inst.attributes[key], 0, `${matDef.id}.${key} should be 0 outside domain`);
      }
    }
  }
});

test('hydrateInventoryItems migrates legacy IndexedDB items without attributeDomain and supports fallback', () => {
  const legacyRecords = [
    {
      instanceId: 'old_ore_1',
      containerId: 'player_bag',
      slotIndex: 0,
      templateId: 'mat_copper_ore',
      nameId: 'Bijih Tembaga',
      itemType: 'material',
      category: 'ore',
      qualityTier: 2,
      quantity: 3,
      stackMax: 30,
      attributes: { kekerasan: 35.4, ketangguhan: 18, ketajaman: 18, kelenturan: 4, kemurnian: 28 },
      traits: [],
    },
    {
      instanceId: 'old_eq_1',
      containerId: 'player_bag',
      slotIndex: 1,
      templateId: 'tool_stone_axe',
      nameId: 'Kapak Batu Dasar',
      itemType: 'equipment',
      category: 'tool',
      qualityTier: 1,
      quantity: 1,
      stackMax: 1,
      attributes: { kekerasan: 16, ketangguhan: 18, ketajaman: 0, kelenturan: 16, kemurnian: 0 },
      traits: [],
    },
  ];

  const hydrated = hydrateInventoryItems(legacyRecords);
  assert.equal(hydrated.length, 2);

  // Material lama diisi otomatis domain & activeAttributes dari materials.js
  assert.equal(hydrated[0].attributeDomain, 'mineral_metal');
  assert.deepEqual(hydrated[0].activeAttributes, ['kekerasan', 'ketajaman', 'kemurnian']);
  assert.deepEqual(getActiveAttributeKeys(hydrated[0]), ['kekerasan', 'ketajaman', 'kemurnian']);

  // Item non-material tanpa domain fallback ke semua atribut > 0
  assert.equal(hydrated[1].attributeDomain, null);
  assert.equal(hydrated[1].activeAttributes, null);
  assert.deepEqual(getActiveAttributeKeys(hydrated[1]), ['kekerasan', 'ketangguhan', 'kelenturan']);
});

test('InventorySystem stacks identical attribute materials and separates distinct quality/traits', () => {
  const state = createInitialGameState();
  const bus = new EventBus();
  const inv = new InventorySystem(state, bus);

  // Two standard softwood stacks should merge into 1 slot
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 10, qualityTier: 1 }));
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 12, qualityTier: 1 }));
  assert.equal(inv.getUsedSlotCount(), 1);
  assert.equal(inv.getBagItems()[0].quantity, 22);

  // Adding qualityTier 2 softwood must occupy a separate slot (attribute-aware stacking)
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 4, qualityTier: 2 }));
  assert.equal(inv.getUsedSlotCount(), 2);

  // Exceeding stackMax (30) spills into a new slot
  inv.addItem(createMaterialInstance('mat_softwood', { quantity: 15, qualityTier: 1 }));
  assert.equal(inv.getUsedSlotCount(), 3);
});

test('InventorySystem enforces capacity overflow and applies Well-Fed Buff when using consumables', () => {
  const state = createInitialGameState();
  state.inventory.capacity = 2;
  const bus = new EventBus();
  const inv = new InventorySystem(state, bus);

  inv.addItem(createEquipmentInstance('tool_stone_axe'));
  inv.addItem(createEquipmentInstance('tool_stone_pickaxe'));

  // Bag is full (2/2)
  const overflowRes = inv.addItem(createMaterialInstance('mat_stone', { quantity: 5 }));
  assert.equal(overflowRes.addedQty, 0);
  assert.equal(overflowRes.overflowQty, 5);

  // Expand capacity and use berry
  state.inventory.capacity = 4;
  state.player.hp = 70;
  const berry = createMaterialInstance('mat_berry', { quantity: 2 });
  inv.addItem(berry);
  const bagBerry = inv.getBagItems().find((it) => it.templateId === 'mat_berry');

  const now = 100000;
  const useRes = inv.useItem(bagBerry.instanceId, now);
  assert.equal(useRes.ok, true);
  assert.ok(state.player.hp > 70);
  assert.ok(state.player.wellFedUntilMs > now);
  assert.equal(state.player.wellFedHpRegen, 2);
  assert.equal(state.player.wellFedStaminaPct, 20);
  assert.equal(bagBerry.quantity, 1);

  // Item stored inside chest cannot be consumed directly via useItem
  const chestBerry = createMaterialInstance('mat_berry', { quantity: 1 });
  chestBerry.containerId = 'chest_str_1';
  state.inventory.items.push(chestBerry);
  const chestUseRes = inv.useItem(chestBerry.instanceId, now);
  assert.equal(chestUseRes.ok, false);
  assert.equal(chestUseRes.reason, 'NOT_FOUND');
});
