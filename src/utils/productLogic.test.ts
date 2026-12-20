import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_REQUIRED_ERROR_MESSAGE,
  DEFAULT_SAVED_LIST_LIMIT,
  DOSE_BASIS_BY_CATEGORY,
  DOSE_VALUE_ERROR_MESSAGE,
  applyRecordUpdate,
  buildDuplicateProductNameMessage,
  filterAndSortCatalog,
  findDuplicateCatalogItemByName,
  formatSmartDose,
  getDoseBasisMeta,
  partitionProductsByCategory,
  removeRecordById,
  sliceCatalogForDisplay,
  validateProductInput,
  type ProductRecord,
} from './productLogic';

test('formatSmartDose handles Powder GM and KG thresholds', () => {
  assert.equal(formatSmartDose(500, 'Powder'), '500 GM');
  assert.equal(formatSmartDose(999, 'Powder'), '999 GM');
  assert.equal(formatSmartDose(1000, 'Powder'), '1 KG');
  assert.equal(formatSmartDose(1500, 'Powder'), '1.5 KG');
});

test('formatSmartDose handles Liquid ML and LTR thresholds', () => {
  assert.equal(formatSmartDose(250, 'Liquid'), '250 ML');
  assert.equal(formatSmartDose(999, 'Liquid'), '999 ML');
  assert.equal(formatSmartDose(1000, 'Liquid'), '1 LTR');
  assert.equal(formatSmartDose(2000, 'Liquid'), '2 LTR');
});

test('validateProductInput validates required fields, mandatory category, and trims text', () => {
  const missingCategory = validateProductInput(
    {
      name: 'Copper Oxychloride',
      doseRaw: '500',
      formulation: 'Powder',
      information: '',
      category: null,
    },
    {requireCategory: true}
  );
  assert.deepEqual(missingCategory, {
    ok: false,
    field: 'category',
    error: CATEGORY_REQUIRED_ERROR_MESSAGE,
  });

  const missingName = validateProductInput({
    name: '   ',
    doseRaw: '500',
    formulation: 'Powder',
    information: '',
  });
  assert.equal(missingName.ok, false);

  for (const badDose of ['0', '0.0', '', '   ', '-1', '-0.5']) {
    const invalidDose = validateProductInput({
      name: 'Copper Oxychloride',
      doseRaw: badDose,
      formulation: 'Powder',
      information: '',
      category: 'Spray',
    });
    assert.deepEqual(invalidDose, {
      ok: false,
      field: 'dose',
      error: DOSE_VALUE_ERROR_MESSAGE,
    });
  }

  const decimalDose = validateProductInput(
    {
      name: 'Copper Oxychloride',
      doseRaw: '0.5',
      formulation: 'Powder',
      information: '',
      category: 'Spray',
    },
    {requireCategory: true}
  );
  assert.deepEqual(decimalDose, {
    ok: true,
    name: 'Copper Oxychloride',
    doseValue: 0.5,
    formulation: 'Powder',
    information: '',
    category: 'Spray',
  });

  const hundredDose = validateProductInput(
    {
      name: 'Humic Acid',
      doseRaw: '100',
      formulation: 'Liquid',
      information: '',
      category: 'Drip',
    },
    {requireCategory: true}
  );
  assert.deepEqual(hundredDose, {
    ok: true,
    name: 'Humic Acid',
    doseValue: 100,
    formulation: 'Liquid',
    information: '',
    category: 'Drip',
  });

  const validProduct = validateProductInput(
    {
      name: '  Copper Oxychloride  ',
      doseRaw: '500',
      formulation: 'Powder',
      information: '  Fungal protection  ',
      category: 'Spray',
    },
    {requireCategory: true}
  );
  assert.deepEqual(validProduct, {
    ok: true,
    name: 'Copper Oxychloride',
    doseValue: 500,
    formulation: 'Powder',
    information: 'Fungal protection',
    category: 'Spray',
  });
});

test('applyRecordUpdate replaces matching item without increasing count and preserves/updates category', () => {
  const original: ProductRecord[] = [
    {
      id: 'prod_1',
      name: 'Copper Oxychloride',
      doseValue: 500,
      formulation: 'Powder',
      information: 'Shield',
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'prod_2',
      name: 'Humic Liquid',
      doseValue: 250,
      formulation: 'Liquid',
      information: '',
      category: 'Drip',
      createdAt: 2000,
      updatedAt: 2000,
    },
  ];

  const edited: ProductRecord = {
    ...original[0],
    doseValue: 1500,
    category: 'Spray',
    updatedAt: 3000,
  };

  const next = applyRecordUpdate(original, edited);
  assert.equal(next.length, 2);
  assert.equal(formatSmartDose(next[0].doseValue, next[0].formulation), '1.5 KG');
  assert.equal(next[0].category, 'Spray');
  assert.equal(next[1].id, 'prod_2');
});

test('removeRecordById deletes only the targeted item', () => {
  const list: ProductRecord[] = [
    {
      id: 'prod_1',
      name: 'A',
      doseValue: 500,
      formulation: 'Powder',
      information: '',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'prod_2',
      name: 'B',
      doseValue: 250,
      formulation: 'Liquid',
      information: '',
      createdAt: 2,
      updatedAt: 2,
    },
  ];
  const next = removeRecordById(list, 'prod_1');
  assert.equal(next.length, 1);
  assert.equal(next[0].id, 'prod_2');
});

test('partitionProductsByCategory separates Spray, Drip, and old uncategorized items exclusively', () => {
  const list: ProductRecord[] = [
    {
      id: 'p1',
      name: 'Spray One',
      doseValue: 500,
      formulation: 'Powder',
      information: '',
      category: 'Spray',
      createdAt: 100,
      updatedAt: 100,
    },
    {
      id: 'p2',
      name: 'Drip One',
      doseValue: 1000,
      formulation: 'Liquid',
      information: '',
      category: 'Drip',
      createdAt: 200,
      updatedAt: 200,
    },
    {
      id: 'p3',
      name: 'Legacy Product',
      doseValue: 250,
      formulation: 'Powder',
      information: '',
      createdAt: 50,
      updatedAt: 50,
    },
  ];

  const grouped = partitionProductsByCategory(list);
  assert.deepEqual(
    grouped.spray.map((p) => p.id),
    ['p1']
  );
  assert.deepEqual(
    grouped.drip.map((p) => p.id),
    ['p2']
  );
  assert.deepEqual(
    grouped.uncategorized.map((p) => p.id),
    ['p3']
  );
});

test('filterAndSortCatalog filters live by name and sorts by az, za, recent_added, recent_used', () => {
  const list: ProductRecord[] = [
    {
      id: 'p_mango',
      name: 'Mancozeb Plus',
      doseValue: 500,
      formulation: 'Powder',
      information: '',
      lastUsedAt: 1200,
      createdAt: 100,
      updatedAt: 500,
    },
    {
      id: 'p_alpha',
      name: 'Alpha Shield',
      doseValue: 250,
      formulation: 'Liquid',
      information: '',
      createdAt: 300,
      updatedAt: 9999,
    },
    {
      id: 'p_zeta',
      name: 'Zeta Boost',
      doseValue: 1000,
      formulation: 'Powder',
      information: '',
      lastUsedAt: 2500,
      createdAt: 200,
      updatedAt: 200,
    },
    {
      id: 'p_unused_old',
      name: 'Legacy Copper',
      doseValue: 100,
      formulation: 'Powder',
      information: '',
      createdAt: 50,
      updatedAt: 50,
    },
  ];

  assert.deepEqual(
    filterAndSortCatalog(list, '  alpha ', 'recent_added').map((p) => p.id),
    ['p_alpha']
  );
  assert.deepEqual(
    filterAndSortCatalog(list, '', 'az').map((p) => p.id),
    ['p_alpha', 'p_unused_old', 'p_mango', 'p_zeta']
  );
  assert.deepEqual(
    filterAndSortCatalog(list, '', 'za').map((p) => p.id),
    ['p_zeta', 'p_mango', 'p_unused_old', 'p_alpha']
  );
  assert.deepEqual(
    filterAndSortCatalog(list, '', 'recent_added').map((p) => p.id),
    ['p_alpha', 'p_zeta', 'p_mango', 'p_unused_old']
  );
  // Real recent_used: Zeta (2500) -> Mango (1200) -> unused items sorted by createdAt desc (Alpha 300 -> Legacy 50)
  assert.deepEqual(
    filterAndSortCatalog(list, '', 'recent_used').map((p) => p.id),
    ['p_zeta', 'p_mango', 'p_alpha', 'p_unused_old']
  );
});

test('buildDuplicateProductNameMessage returns exact category-specific warnings', () => {
  assert.equal(buildDuplicateProductNameMessage('Spray'), 'This product is already saved in Spray.');
  assert.equal(buildDuplicateProductNameMessage('Drip'), 'This product is already saved in Drip.');
  assert.equal(
    buildDuplicateProductNameMessage('Basal Dose'),
    'This product is already saved in Basal Dose.'
  );
});

test('findDuplicateCatalogItemByName enforces case/whitespace-insensitive category-wise matching and edit excludeId', () => {
  const products: ProductRecord[] = [
    {
      id: 's1',
      name: 'Test Zinc',
      doseValue: 100,
      formulation: 'Powder',
      information: '',
      category: 'Spray',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 's2',
      name: 'Copper Mix',
      doseValue: 250,
      formulation: 'Liquid',
      information: '',
      category: 'Spray',
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: 'd1',
      name: 'Humic Gold',
      doseValue: 500,
      formulation: 'Liquid',
      information: '',
      category: 'Drip',
      createdAt: 3,
      updatedAt: 3,
    },
    {
      id: 'u1',
      name: 'Legacy Only',
      doseValue: 100,
      formulation: 'Powder',
      information: '',
      createdAt: 4,
      updatedAt: 4,
    },
  ];

  // Same name in same category blocked regardless of case/surrounding whitespace
  assert.equal(
    findDuplicateCatalogItemByName(products, '  test zinc  ', {category: 'Spray'})?.id,
    's1'
  );
  // Same name allowed in Drip when only present in Spray
  assert.equal(findDuplicateCatalogItemByName(products, 'Test Zinc', {category: 'Drip'}), null);
  // Uncategorized item does not block Spray or Drip
  assert.equal(
    findDuplicateCatalogItemByName(products, 'Legacy Only', {category: 'Spray'}),
    null
  );

  // Edit own item keeping same name -> allowed (excludeId skips self)
  assert.equal(
    findDuplicateCatalogItemByName(products, '  test zinc ', {
      category: 'Spray',
      excludeId: 's1',
    }),
    null
  );
  // Edit item renaming to another existing item in same category -> blocked
  assert.equal(
    findDuplicateCatalogItemByName(products, 'ZEBRA ZINC', {category: 'Spray'}),
    null
  );
  assert.equal(
    findDuplicateCatalogItemByName(products, '  test zinc ', {
      category: 'Spray',
      excludeId: 's2',
    })?.id,
    's1'
  );

  // Separate basal dose catalog check (no category filter needed)
  const basal: ProductRecord[] = [
    {
      id: 'b1',
      name: 'Test Zinc',
      doseValue: 1000,
      formulation: 'Powder',
      information: '',
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  assert.equal(findDuplicateCatalogItemByName(basal, 'test zinc')?.id, 'b1');
  assert.equal(findDuplicateCatalogItemByName(basal, 'test zinc', {excludeId: 'b1'}), null);
});

test('DOSE_BASIS_BY_CATEGORY and getDoseBasisMeta provide consistent labels across Spray, Drip, and Basal Dose', () => {
  assert.equal(DOSE_BASIS_BY_CATEGORY.spray.doseBasisLabel, 'Dose per 200 L water');
  assert.equal(DOSE_BASIS_BY_CATEGORY.spray.shortSlashSuffix, '/ 200 L');
  assert.equal(
    DOSE_BASIS_BY_CATEGORY.spray.importBoxHelperText,
    'Dose in file should be per 200 L water'
  );
  assert.equal(DOSE_BASIS_BY_CATEGORY.spray.formFieldLabel, 'Dose (per 200 L water)');

  assert.equal(DOSE_BASIS_BY_CATEGORY.drip.doseBasisLabel, 'Dose per acre');
  assert.equal(DOSE_BASIS_BY_CATEGORY.drip.shortSlashSuffix, '/ acre');
  assert.equal(DOSE_BASIS_BY_CATEGORY.drip.importBoxHelperText, 'Dose in file should be per acre');
  assert.equal(DOSE_BASIS_BY_CATEGORY.drip.formFieldLabel, 'Dose (per acre)');

  assert.equal(DOSE_BASIS_BY_CATEGORY.basal.doseBasisLabel, 'Dose per plant');
  assert.equal(DOSE_BASIS_BY_CATEGORY.basal.shortSlashSuffix, '/ plant');
  assert.equal(
    DOSE_BASIS_BY_CATEGORY.basal.importBoxHelperText,
    'Dose in file should be per plant'
  );
  assert.equal(DOSE_BASIS_BY_CATEGORY.basal.formFieldLabel, 'Dose (per plant)');

  assert.equal(getDoseBasisMeta('Spray'), DOSE_BASIS_BY_CATEGORY.spray);
  assert.equal(getDoseBasisMeta('drip'), DOSE_BASIS_BY_CATEGORY.drip);
  assert.equal(getDoseBasisMeta('Basal Dose'), DOSE_BASIS_BY_CATEGORY.basal);
  assert.equal(getDoseBasisMeta(null), null);
});

test('sliceCatalogForDisplay shows all items with no toggle when count <= 5, and caps at 5 until expanded', () => {
  const makeItems = (count: number): ProductRecord[] =>
    Array.from({length: count}, (_, idx) => ({
      id: `item_${idx + 1}`,
      name: `Product ${idx + 1}`,
      doseValue: 100 + idx,
      formulation: 'Powder',
      information: '',
      category: 'Spray',
      createdAt: 1000 - idx,
      updatedAt: 1000 - idx,
    }));

  assert.equal(DEFAULT_SAVED_LIST_LIMIT, 5);

  const emptySlice = sliceCatalogForDisplay([], false);
  assert.deepEqual(emptySlice, {
    visibleItems: [],
    totalCount: 0,
    canToggle: false,
    isExpanded: false,
  });

  const fiveItems = makeItems(5);
  const exactFiveCollapsed = sliceCatalogForDisplay(fiveItems, false);
  assert.equal(exactFiveCollapsed.visibleItems.length, 5);
  assert.equal(exactFiveCollapsed.totalCount, 5);
  assert.equal(exactFiveCollapsed.canToggle, false);
  assert.equal(exactFiveCollapsed.isExpanded, false);

  // Even if expanded flag is true, <= 5 items never shows toggle
  const exactFiveExpanded = sliceCatalogForDisplay(fiveItems, true);
  assert.equal(exactFiveExpanded.canToggle, false);
  assert.equal(exactFiveExpanded.isExpanded, false);

  const sixItems = makeItems(6);
  const collapsedSix = sliceCatalogForDisplay(sixItems, false);
  assert.equal(collapsedSix.totalCount, 6);
  assert.equal(collapsedSix.canToggle, true);
  assert.equal(collapsedSix.isExpanded, false);
  assert.deepEqual(
    collapsedSix.visibleItems.map((i) => i.id),
    ['item_1', 'item_2', 'item_3', 'item_4', 'item_5']
  );

  const expandedSix = sliceCatalogForDisplay(sixItems, true);
  assert.equal(expandedSix.totalCount, 6);
  assert.equal(expandedSix.canToggle, true);
  assert.equal(expandedSix.isExpanded, true);
  assert.deepEqual(
    expandedSix.visibleItems.map((i) => i.id),
    ['item_1', 'item_2', 'item_3', 'item_4', 'item_5', 'item_6']
  );

  const largeItems = makeItems(523);
  assert.equal(sliceCatalogForDisplay(largeItems, false).visibleItems.length, 5);
  assert.equal(sliceCatalogForDisplay(largeItems, true).visibleItems.length, 523);
});
