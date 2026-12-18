import assert from 'node:assert/strict';
import test from 'node:test';
import type {HistoryRecord} from './historyLogic.ts';
import {
  computeHomeDashboardStats,
  formatWelcomeDate,
  hasActiveDraftContent,
} from './homeDashboardLogic.ts';
import type {ProductRecord} from './productLogic.ts';
import {createInitialScheduleDraft} from './scheduleLogic.ts';

function makeProduct(
  id: string,
  name: string,
  category?: 'Spray' | 'Drip'
): ProductRecord {
  return {
    id,
    name,
    doseValue: 100,
    formulation: 'Powder',
    information: '',
    ...(category ? {category} : {}),
    createdAt: 1000,
    updatedAt: 1000,
  };
}

function makeHistory(overrides: Partial<HistoryRecord> & {id: string}): HistoryRecord {
  return {
    farmerName: 'Ramesh Patil',
    sharedAt: new Date(2026, 11, 17, 10, 0).getTime(),
    actionType: 'shared',
    fileName: 'Ramesh_Patil_18Dec2026.png',
    imageDataUrl: 'data:image/png;base64,AA==',
    thumbnailDataUrl: 'data:image/jpeg;base64,AA==',
    imageWidth: 2480,
    imageHeight: 3508,
    dateCount: 1,
    ...overrides,
  };
}

test('formatWelcomeDate renders readable day, date, month, and year', () => {
  const dec17 = new Date(2026, 11, 17, 12, 0);
  assert.equal(formatWelcomeDate(dec17), 'Thursday, 17 December 2026');
});

test('computeHomeDashboardStats handles empty database gracefully with all zeros', () => {
  const now = new Date(2026, 11, 17, 15, 0).getTime();
  const stats = computeHomeDashboardStats([], [], [], now, null);

  assert.equal(stats.totalProducts, 0);
  assert.equal(stats.sprayProductsCount, 0);
  assert.equal(stats.dripProductsCount, 0);
  assert.equal(stats.basalProductsCount, 0);
  assert.equal(stats.totalSchedulesShared, 0);
  assert.equal(stats.thisMonthSchedulesCount, 0);
  assert.equal(stats.totalFarmersCount, 0);
  assert.equal(stats.historyCount, 0);
  assert.equal(stats.draftsCount, 0);
});

test('hasActiveDraftContent detects empty vs active schedule drafts accurately', () => {
  assert.equal(hasActiveDraftContent(null), false);

  const emptyDraft = createInitialScheduleDraft('d1', null);
  assert.equal(hasActiveDraftContent(emptyDraft), false);

  const namedDraft = {...emptyDraft, farmerName: 'Ramesh Patil'};
  assert.equal(hasActiveDraftContent(namedDraft), true);

  const categoryDraft = createInitialScheduleDraft('d2', 'spray');
  assert.equal(hasActiveDraftContent(categoryDraft), true);
});

test('computeHomeDashboardStats aggregates product counts, schedule/farmer KPIs, historyCount, and draftsCount', () => {
  const now = new Date(2026, 11, 17, 15, 0).getTime();

  const products: ProductRecord[] = [
    makeProduct('p1', 'Copper', 'Spray'),
    makeProduct('p2', 'Mancozeb', 'Spray'),
    makeProduct('p3', '19-19-19', 'Drip'),
  ];
  const basalDoses: ProductRecord[] = [
    makeProduct('b1', 'Neem Cake'),
    makeProduct('b2', 'SSP'),
  ];

  const history: HistoryRecord[] = [
    makeHistory({
      id: 'h1',
      farmerName: 'Ramesh Patil',
      sharedAt: new Date(2026, 11, 17, 14, 0).getTime(),
      category: 'spray',
    }),
    makeHistory({
      id: 'h2',
      farmerName: 'ramesh patil',
      sharedAt: new Date(2026, 11, 17, 9, 0).getTime(),
      category: 'drip',
    }),
    makeHistory({
      id: 'h3',
      farmerName: 'Suresh Deshmukh',
      sharedAt: new Date(2026, 11, 15, 11, 0).getTime(),
      category: 'basal',
    }),
    makeHistory({
      id: 'h4',
      farmerName: 'Anita Shinde',
      sharedAt: new Date(2026, 10, 20, 11, 0).getTime(), // Nov 2026 (prior month)
      category: 'spray',
    }),
    makeHistory({
      id: 'h5',
      farmerName: 'Mahesh Kale',
      sharedAt: new Date(2026, 11, 12, 10, 0).getTime(),
      category: 'drip',
    }),
    makeHistory({
      id: 'h6',
      farmerName: 'Ganesh More',
      sharedAt: new Date(2026, 11, 11, 10, 0).getTime(),
      category: 'spray',
    }),
  ];

  const activeDraft = {
    ...createInitialScheduleDraft('d1', 'spray'),
    farmerName: 'Vijay Patil',
  };

  const stats = computeHomeDashboardStats(products, basalDoses, history, now, activeDraft);

  assert.equal(stats.totalProducts, 5);
  assert.equal(stats.sprayProductsCount, 2);
  assert.equal(stats.dripProductsCount, 1);
  assert.equal(stats.basalProductsCount, 2);

  assert.equal(stats.totalSchedulesShared, 6);
  assert.equal(stats.thisMonthSchedulesCount, 5);
  assert.equal(stats.totalFarmersCount, 5); // Ramesh Patil counted once case-insensitively
  assert.equal(stats.historyCount, 6);
  assert.equal(stats.draftsCount, 1);
});
