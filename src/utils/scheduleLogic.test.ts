import assert from 'node:assert/strict';
import test from 'node:test';
import {computeA4LayoutPlan} from './a4LayoutEngine.ts';
import type {ContactRecord} from './contactLogic.ts';
import type {ProductRecord} from './productLogic.ts';
import {
  addBasalToDraft,
  addNextDateBlock,
  addProductToDateBlock,
  DUPLICATE_PRODUCT_WARNING_MESSAGE,
  MISSING_DATE_BEFORE_PREVIEW_MESSAGE,
  buildDuplicateDateWarningMessage,
  buildHistoryCategoryMetadata,
  clearAndSwitchScheduleCategory,
  clearSelectedContactInDraft,
  collectUsedCatalogIds,
  commitCurrentCategoryToDraft,
  createInitialScheduleDraft,
  deleteSavedCategoryFromDraft,
  filterContactsForScheduleSearch,
  filterStrictCategoryProducts,
  findAnyDuplicateDatePair,
  findDuplicateDateInDates,
  formatCalendarDateForInput,
  formatPickerProductLabel,
  getAllScheduleDatesAcrossDraft,
  getEffectiveCategorySections,
  getFirstScheduleDateAcrossDraft,
  getLineDisplayDose,
  getSavedCategoriesInOrder,
  getScheduleZeroOrEmptyDoseIssues,
  hasScheduleCategoryProgress,
  hasUnsavedCategoryProgress,
  isCompleteNormalizedDateInput,
  isCategorySaved,
  isLineDoseModified,
  isProductAlreadyInDateBlock,
  isProductInSelectedLines,
  removeDateBlock,
  removeLineFromDraft,
  resetLineDoseToOriginal,
  saveAndSwitchScheduleCategory,
  searchAndSortScheduleProducts,
  selectContactInDraft,
  switchScheduleCategoryDirect,
  updateDateBlockText,
  updateLineTemporaryDose,
  validateScheduleBeforePreview,
} from './scheduleLogic.ts';

const SAMPLE_SPRAY_POWDER: ProductRecord = {
  id: 'prod_1',
  name: 'Mancozeb 75% WP',
  doseValue: 500,
  formulation: 'Powder',
  information: 'Preventive fungicide',
  category: 'Spray',
  createdAt: 1000,
  updatedAt: 1000,
};

const SAMPLE_DRIP_LIQUID: ProductRecord = {
  id: 'prod_2',
  name: 'Humic Gold Liquid',
  doseValue: 2000,
  formulation: 'Liquid',
  information: 'Root booster',
  category: 'Drip',
  createdAt: 2000,
  updatedAt: 2000,
};

const SAMPLE_UNCATEGORIZED: ProductRecord = {
  id: 'prod_old',
  name: 'Legacy Copper',
  doseValue: 500,
  formulation: 'Powder',
  information: 'No category yet',
  createdAt: 500,
  updatedAt: 500,
};

const SAMPLE_BASAL: ProductRecord = {
  id: 'basal_1',
  name: 'Neem Cake Organic',
  doseValue: 1500,
  formulation: 'Powder',
  information: 'Soil application',
  createdAt: 3000,
  updatedAt: 3000,
};

test('formatCalendarDateForInput formats ISO date cleanly', () => {
  assert.equal(formatCalendarDateForInput('2026-12-20'), '20 Dec 2026');
  assert.equal(formatCalendarDateForInput('custom text'), 'custom text');
});

test('strict category filtering isolates Spray, Drip, and Basal Dose completely even during search', () => {
  const products = [SAMPLE_SPRAY_POWDER, SAMPLE_DRIP_LIQUID, SAMPLE_UNCATEGORIZED];
  const basals = [SAMPLE_BASAL];

  assert.deepEqual(
    filterStrictCategoryProducts(products, basals, 'spray').map((p) => p.id),
    ['prod_1']
  );
  assert.deepEqual(
    filterStrictCategoryProducts(products, basals, 'drip').map((p) => p.id),
    ['prod_2']
  );
  assert.deepEqual(
    filterStrictCategoryProducts(products, basals, 'basal').map((p) => p.id),
    ['basal_1']
  );

  // Searching "Humic" inside Spray schedule returns 0 results (Drip product never leaks into Spray)
  assert.equal(
    searchAndSortScheduleProducts(products, basals, 'spray', 'Humic', 'az').length,
    0
  );
  // Searching "Neem" inside Drip schedule returns 0 results
  assert.equal(
    searchAndSortScheduleProducts(products, basals, 'drip', 'Neem', 'az').length,
    0
  );
  // Searching "Neem" inside Basal Dose schedule finds Basal Dose
  assert.deepEqual(
    searchAndSortScheduleProducts(products, basals, 'basal', 'Neem', 'az').map((p) => p.id),
    ['basal_1']
  );
  assert.equal(formatPickerProductLabel(SAMPLE_SPRAY_POWDER), 'Mancozeb 75% WP - 500 GM');
});

test('validateScheduleBeforePreview requires farmerName, category, and selected date', () => {
  let draft = createInitialScheduleDraft('date_1');
  assert.equal(validateScheduleBeforePreview(draft).ok, false);

  draft = {...draft, farmerName: 'Ramesh Patil'};
  assert.equal(validateScheduleBeforePreview(draft).ok, false);

  draft = createInitialScheduleDraft('date_1', 'spray');
  assert.equal(validateScheduleBeforePreview(draft).ok, false);

  draft = {...draft, farmerName: 'Ramesh Patil'};
  const missingDateCheck = validateScheduleBeforePreview(draft);
  assert.equal(missingDateCheck.ok, false);
  if (!missingDateCheck.ok) {
    assert.equal(missingDateCheck.field, 'date');
    assert.equal(missingDateCheck.error, MISSING_DATE_BEFORE_PREVIEW_MESSAGE);
    assert.equal(missingDateCheck.missingDateCategory, 'spray');
    assert.equal(missingDateCheck.missingDateId, 'date_1');
  }

  draft = updateDateBlockText(draft, 'date_1', '18 Dec 2026');
  assert.equal(validateScheduleBeforePreview(draft).ok, true);
});

test('validateScheduleBeforePreview blocks old drafts without dates and multi-date blocks with products missing a date', () => {
  // New schedule starts with empty date
  const freshDraft = createInitialScheduleDraft('d_fresh', 'spray');
  assert.equal(freshDraft.dates[0].dateText, '');

  // Saved draft with products and no date saved (category: null) -> blocked
  let savedNoDateDraft = createInitialScheduleDraft('d_old', 'spray');
  savedNoDateDraft.farmerName = 'Ganesh Patil';
  savedNoDateDraft = addProductToDateBlock(
    savedNoDateDraft,
    'd_old',
    'spray',
    SAMPLE_SPRAY_POWDER,
    'l_old'
  );
  savedNoDateDraft = commitCurrentCategoryToDraft(savedNoDateDraft);
  savedNoDateDraft = {...savedNoDateDraft, category: null};

  const oldDraftCheck = validateScheduleBeforePreview(savedNoDateDraft);
  assert.equal(oldDraftCheck.ok, false);
  if (!oldDraftCheck.ok) {
    assert.equal(oldDraftCheck.field, 'date');
    assert.equal(oldDraftCheck.error, MISSING_DATE_BEFORE_PREVIEW_MESSAGE);
    assert.equal(oldDraftCheck.missingDateCategory, 'spray');
    assert.equal(oldDraftCheck.missingDateId, 'd_old');
  }

  // Multi-date: Date 1 has date & product, Date 2 has product without date -> blocked on Date 2
  let multiDate = createInitialScheduleDraft('d1', 'spray');
  multiDate.farmerName = 'Suresh Kale';
  multiDate = updateDateBlockText(multiDate, 'd1', '18 Dec 2026');
  multiDate = addProductToDateBlock(multiDate, 'd1', 'spray', SAMPLE_SPRAY_POWDER, 'l1');
  multiDate = addNextDateBlock(multiDate, 'd2');
  multiDate = addProductToDateBlock(multiDate, 'd2', 'spray', SAMPLE_SPRAY_POWDER, 'l2');

  const multiCheck = validateScheduleBeforePreview(multiDate);
  assert.equal(multiCheck.ok, false);
  if (!multiCheck.ok) {
    assert.equal(multiCheck.field, 'date');
    assert.equal(multiCheck.missingDateId, 'd2');
  }

  // Multi-category: Spray saved with date, switched to untouched Drip -> allowed to preview Spray
  let multiCat = createInitialScheduleDraft('ds1', 'spray');
  multiCat.farmerName = 'Mahesh Kale';
  multiCat = updateDateBlockText(multiCat, 'ds1', '19 Dec 2026');
  multiCat = addProductToDateBlock(multiCat, 'ds1', 'spray', SAMPLE_SPRAY_POWDER, 'ls1');
  multiCat = saveAndSwitchScheduleCategory(multiCat, 'drip', 'dd1');
  assert.equal(validateScheduleBeforePreview(multiCat).ok, true);

  // Add Drip product without Drip date -> blocked on dd1
  multiCat = addProductToDateBlock(multiCat, 'dd1', 'drip', SAMPLE_DRIP_LIQUID, 'ld1');
  const dripCheck = validateScheduleBeforePreview(multiCat);
  assert.equal(dripCheck.ok, false);
  if (!dripCheck.ok) {
    assert.equal(dripCheck.missingDateCategory, 'drip');
    assert.equal(dripCheck.missingDateId, 'dd1');
  }
});

test('switching category detects progress and clears previous category selections completely', () => {
  let draft = createInitialScheduleDraft('date_1', 'spray');
  draft.farmerName = 'Ganesh Patil';
  assert.equal(hasScheduleCategoryProgress(draft), false);

  draft = updateDateBlockText(draft, 'date_1', '20 Dec 2026');
  draft = addProductToDateBlock(draft, 'date_1', 'spray', SAMPLE_SPRAY_POWDER, 'line_1');
  assert.equal(hasScheduleCategoryProgress(draft), true);

  const switched = clearAndSwitchScheduleCategory(draft, 'drip', 'date_fresh');
  assert.equal(switched.category, 'drip');
  assert.equal(switched.farmerName, 'Ganesh Patil');
  assert.equal(switched.dates.length, 1);
  assert.equal(switched.dates[0].dateText, '');
  assert.equal(switched.dates[0].sprayProducts.length, 0);
  assert.equal(switched.dates[0].dripProducts.length, 0);
  assert.equal(switched.dates[0].basalProducts.length, 0);
});

test('temporary dose edit updates farmer schedule smart unit without mutating original ProductRecord', () => {
  const originalSnapshot = structuredClone(SAMPLE_SPRAY_POWDER);
  let draft = createInitialScheduleDraft('date_1', 'spray');
  draft = addProductToDateBlock(draft, 'date_1', 'spray', SAMPLE_SPRAY_POWDER, 'line_1');

  draft = updateLineTemporaryDose(
    draft,
    {kind: 'date', dateId: 'date_1', channel: 'spray'},
    'line_1',
    '1500'
  );

  const line = draft.dates[0].sprayProducts[0];
  assert.equal(line.doseValue, 1500);
  assert.equal(getLineDisplayDose(line), '1.5 KG');
  assert.equal(line.originalDoseValue, 500);
  assert.equal(isLineDoseModified(line), true);
  assert.deepEqual(SAMPLE_SPRAY_POWDER, originalSnapshot);

  draft = resetLineDoseToOriginal(draft, {kind: 'date', dateId: 'date_1', channel: 'spray'}, 'line_1');
  const resetLine = draft.dates[0].sprayProducts[0];
  assert.equal(resetLine.doseValue, 500);
  assert.equal(getLineDisplayDose(resetLine), '500 GM');
  assert.equal(isLineDoseModified(resetLine), false);
});

test('removeLineFromDraft and removeDateBlock remove targeted items safely', () => {
  let draft = createInitialScheduleDraft('date_1', 'basal');
  draft = addNextDateBlock(draft, 'date_2');
  draft = addBasalToDraft(draft, SAMPLE_BASAL, 'line_b1');
  draft = removeLineFromDraft(draft, {kind: 'basal'}, 'line_b1');
  assert.equal(draft.basalDoses.length, 0);

  draft = removeDateBlock(draft, 'date_2');
  assert.equal(draft.dates.length, 1);
  draft = removeDateBlock(draft, 'date_1');
  assert.equal(draft.dates.length, 1);
});

test('Save & Switch saves all 3 categories for same farmer, keeps farmerName, and loads saved sections cleanly in Spray -> Basal -> Drip order', () => {
  // 1. Build Drip first (out of order) to verify fixed order Spray -> Basal -> Drip regardless of creation order
  let draft = createInitialScheduleDraft('d_drip_1', 'drip');
  draft.farmerName = 'Ramesh Patil';
  draft = updateDateBlockText(draft, 'd_drip_1', '28 Dec 2026');
  draft = addProductToDateBlock(draft, 'd_drip_1', 'drip', SAMPLE_DRIP_LIQUID, 'l_dr1');
  assert.equal(hasUnsavedCategoryProgress(draft), true);

  // Save & Switch to Spray -> opens fresh Spray form while Drip is Saved
  draft = saveAndSwitchScheduleCategory(draft, 'spray', 'd_spray_1');
  assert.equal(draft.farmerName, 'Ramesh Patil');
  assert.equal(draft.category, 'spray');
  assert.equal(draft.dates.length, 1);
  assert.equal(draft.dates[0].dateText, '');
  assert.equal(isCategorySaved(draft, 'drip'), true);
  assert.equal(isCategorySaved(draft, 'spray'), false);

  // Build Spray with 2 dates
  draft = updateDateBlockText(draft, 'd_spray_1', '18 Dec 2026');
  draft = addProductToDateBlock(draft, 'd_spray_1', 'spray', SAMPLE_SPRAY_POWDER, 'l_s1');
  draft = addNextDateBlock(draft, 'd_spray_2');
  draft = updateDateBlockText(draft, 'd_spray_2', '25 Dec 2026');
  draft = addProductToDateBlock(draft, 'd_spray_2', 'spray', SAMPLE_SPRAY_POWDER, 'l_s2');

  // Save & Switch to Basal Dose
  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'd_basal_1');
  assert.equal(draft.category, 'basal');
  assert.deepEqual(getSavedCategoriesInOrder(draft), ['spray', 'drip']);
  assert.equal(draft.dates[0].dateText, '');

  // Right after switching to empty Basal, effective sections show Spray then Drip (no empty Basal orphan)
  assert.deepEqual(
    getEffectiveCategorySections(draft).map((s) => s.category),
    ['spray', 'drip']
  );

  // Add Basal Dose product
  draft = updateDateBlockText(draft, 'd_basal_1', '20 Dec 2026');
  draft = addProductToDateBlock(draft, 'd_basal_1', 'basal', SAMPLE_BASAL, 'l_b1');

  // Fixed order is always Spray -> Basal -> Drip
  assert.deepEqual(
    getEffectiveCategorySections(draft).map((s) => s.category),
    ['spray', 'basal', 'drip']
  );
  assert.equal(getFirstScheduleDateAcrossDraft(draft), '18 Dec 2026');
  assert.deepEqual(getAllScheduleDatesAcrossDraft(draft), [
    '18 Dec 2026',
    '25 Dec 2026',
    '20 Dec 2026',
    '28 Dec 2026',
  ]);
});

test('switching back to saved Spray loads old 2 dates, editing updates in-place with zero duplicates, and Clear & Switch preserves saved categories', () => {
  let draft = createInitialScheduleDraft('d1', 'spray');
  draft.farmerName = 'Ganesh Patil';
  draft = updateDateBlockText(draft, 'd1', '18 Dec 2026');
  draft = addProductToDateBlock(draft, 'd1', 'spray', SAMPLE_SPRAY_POWDER, 'l1');
  draft = addNextDateBlock(draft, 'd2');
  draft = updateDateBlockText(draft, 'd2', '25 Dec 2026');
  draft = addProductToDateBlock(draft, 'd2', 'spray', SAMPLE_SPRAY_POWDER, 'l2');

  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'b1');
  draft = updateDateBlockText(draft, 'b1', '20 Dec 2026');
  draft = addProductToDateBlock(draft, 'b1', 'basal', SAMPLE_BASAL, 'lb1');

  // Save Basal & Switch back to Spray -> old 2 dates load
  draft = saveAndSwitchScheduleCategory(draft, 'spray', 'unused');
  assert.equal(draft.category, 'spray');
  assert.equal(draft.dates.length, 2);
  assert.equal(draft.dates[0].dateText, '18 Dec 2026');
  assert.equal(draft.dates[1].dateText, '25 Dec 2026');
  // Unchanged saved section should not trigger unsaved progress warning on direct switch
  assert.equal(hasUnsavedCategoryProgress(draft), false);

  // Modify dose on Spray -> now has unsaved edits
  draft = updateLineTemporaryDose(draft, {kind: 'date', dateId: 'd1', channel: 'spray'}, 'l1', '750');
  assert.equal(hasUnsavedCategoryProgress(draft), true);

  // Commit / preview produces updated Spray + Basal with no duplicate sections
  const committed = commitCurrentCategoryToDraft(draft);
  const sections = getEffectiveCategorySections(committed);
  assert.deepEqual(sections.map((s) => s.category), ['spray', 'basal']);
  assert.equal(sections[0].dates[0].sprayProducts[0].doseValue, 750);

  // Start typing unsaved Drip, then Clear & Switch to Spray: clears Drip only, preserves Spray and Basal
  draft = saveAndSwitchScheduleCategory(committed, 'drip', 'dr1');
  draft = updateDateBlockText(draft, 'dr1', '30 Dec 2026');
  draft = clearAndSwitchScheduleCategory(draft, 'spray', 'unused2');
  assert.equal(isCategorySaved(draft, 'spray'), true);
  assert.equal(isCategorySaved(draft, 'basal'), true);
  assert.equal(isCategorySaved(draft, 'drip'), false);
});

test('deleteSavedCategoryFromDraft deletes only target category and keeps others + farmerName', () => {
  let draft = createInitialScheduleDraft('s1', 'spray');
  draft.farmerName = 'Suresh Kale';
  draft = updateDateBlockText(draft, 's1', '18 Dec 2026');
  draft = addProductToDateBlock(draft, 's1', 'spray', SAMPLE_SPRAY_POWDER, 'ls1');
  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'b1');
  draft = updateDateBlockText(draft, 'b1', '20 Dec 2026');
  draft = addProductToDateBlock(draft, 'b1', 'basal', SAMPLE_BASAL, 'lb1');
  draft = saveAndSwitchScheduleCategory(draft, 'drip', 'dr1');
  draft = updateDateBlockText(draft, 'dr1', '28 Dec 2026');
  draft = addProductToDateBlock(draft, 'dr1', 'drip', SAMPLE_DRIP_LIQUID, 'ldr1');

  // Delete middle saved category (basal) while editing drip
  draft = deleteSavedCategoryFromDraft(draft, 'basal', 'fresh');
  assert.equal(draft.farmerName, 'Suresh Kale');
  assert.equal(isCategorySaved(draft, 'spray'), true);
  assert.equal(isCategorySaved(draft, 'basal'), false);
  assert.equal(draft.category, 'drip');
  assert.deepEqual(
    getEffectiveCategorySections(draft).map((s) => s.category),
    ['spray', 'drip']
  );

  // Switch directly when target is already saved and current was cleared
  draft = deleteSavedCategoryFromDraft(draft, 'drip', 'fresh2');
  assert.equal(draft.category, null);
  draft = switchScheduleCategoryDirect(draft, 'spray', 'fresh3');
  assert.equal(draft.category, 'spray');
  assert.equal(draft.dates[0].dateText, '18 Dec 2026');
});

test('zero or empty temporary dose never retains old doseValue and reports exact category, date, and product warnings', () => {
  let draft = createInitialScheduleDraft('d_spray', 'spray');
  draft.farmerName = 'Ramesh Patil';
  draft = updateDateBlockText(draft, 'd_spray', '19/06/2026');
  draft = addProductToDateBlock(
    draft,
    'd_spray',
    'spray',
    {...SAMPLE_DRIP_LIQUID, id: 'prod_humic', name: 'Humic Acid', category: 'Spray'},
    'l_humic'
  );

  // Set dose to 0 -> old doseValue (2000) must NOT remain
  draft = updateLineTemporaryDose(
    draft,
    {kind: 'date', dateId: 'd_spray', channel: 'spray'},
    'l_humic',
    '0'
  );
  assert.equal(draft.dates[0].sprayProducts[0].doseValue, 0);
  assert.equal(getLineDisplayDose(draft.dates[0].sprayProducts[0]), '');

  // Add second date under drip with empty dose after valid spray? First check current scope
  const currentIssues = getScheduleZeroOrEmptyDoseIssues(draft, {scope: 'current'});
  assert.deepEqual(
    currentIssues.map((i) => i.message),
    ['Warning: Spray - 19/06/2026 - Humic Acid dose is 0. Please enter a valid dose.']
  );

  // Build valid spray, switch to drip, add empty dose and negative/zero basal
  draft = updateLineTemporaryDose(
    draft,
    {kind: 'date', dateId: 'd_spray', channel: 'spray'},
    'l_humic',
    '500'
  );
  draft = saveAndSwitchScheduleCategory(draft, 'drip', 'd_drip');
  draft = updateDateBlockText(draft, 'd_drip', '21/06/2026');
  draft = addProductToDateBlock(draft, 'd_drip', 'drip', SAMPLE_DRIP_LIQUID, 'l_drip');
  draft = updateLineTemporaryDose(
    draft,
    {kind: 'date', dateId: 'd_drip', channel: 'drip'},
    'l_drip',
    ''
  );
  assert.equal(draft.dates[0].dripProducts[0].doseValue, 0);

  const allIssues = getScheduleZeroOrEmptyDoseIssues(draft);
  assert.deepEqual(
    allIssues.map((i) => i.message),
    ['Warning: Drip - 21/06/2026 - Humic Gold Liquid dose is empty. Please enter a valid dose.']
  );
});

test('buildHistoryCategoryMetadata extracts all 3 categories and per-date category entries cleanly', () => {
  let draft = createInitialScheduleDraft('d_drip', 'drip');
  draft.farmerName = 'Rajeshwar More';
  draft = updateDateBlockText(draft, 'd_drip', '22/12/2026');
  draft = addProductToDateBlock(draft, 'd_drip', 'drip', SAMPLE_DRIP_LIQUID, 'ld1');

  draft = saveAndSwitchScheduleCategory(draft, 'spray', 'd_spray');
  draft = updateDateBlockText(draft, 'd_spray', '18/12/2026');
  draft = addProductToDateBlock(draft, 'd_spray', 'spray', SAMPLE_SPRAY_POWDER, 'ls1');

  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'd_basal');
  draft = updateDateBlockText(draft, 'd_basal', '20/12/2026');
  draft = addProductToDateBlock(draft, 'd_basal', 'basal', SAMPLE_BASAL, 'lb1');

  const meta = buildHistoryCategoryMetadata(draft);
  assert.deepEqual(meta.categories, ['spray', 'basal', 'drip']);
  assert.equal(meta.primaryCategory, 'spray');
  assert.equal(meta.totalDateCount, 3);
  assert.deepEqual(meta.categoryDates, [
    {category: 'spray', date: '18 Dec 2026'},
    {category: 'basal', date: '20 Dec 2026'},
    {category: 'drip', date: '22 Dec 2026'},
  ]);
  assert.deepEqual(meta.scheduleDates, ['18 Dec 2026', '20 Dec 2026', '22 Dec 2026']);
});

test('collectUsedCatalogIds collects product and basal sourceIds across all saved and active categories', () => {
  let draft = createInitialScheduleDraft('d_spray', 'spray');
  draft.farmerName = 'Ramesh';
  draft = addProductToDateBlock(draft, 'd_spray', 'spray', SAMPLE_SPRAY_POWDER, 'ls1');

  draft = saveAndSwitchScheduleCategory(draft, 'drip', 'd_drip');
  draft = addProductToDateBlock(draft, 'd_drip', 'drip', SAMPLE_DRIP_LIQUID, 'ld1');

  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'd_basal');
  draft = addProductToDateBlock(draft, 'd_basal', 'basal', SAMPLE_BASAL, 'lb1');

  const used = collectUsedCatalogIds(draft);
  assert.deepEqual(used.productIds.sort(), ['prod_1', 'prod_2']);
  assert.deepEqual(used.basalIds, ['basal_1']);
});

test('duplicate date detection blocks same date within same category across formats while allowing same date in different categories', () => {
  let draft = createInitialScheduleDraft('d1', 'spray');
  draft.farmerName = 'Ramesh';
  draft = updateDateBlockText(draft, 'd1', '19 Jun 2026');
  draft = addNextDateBlock(draft, 'd2');

  // Empty strings never count as duplicates
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', ''), null);
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '   '), null);

  // Equivalent dates in different formats inside Spray ARE duplicates
  assert.equal(isCompleteNormalizedDateInput('19/06/2026'), true);
  assert.equal(isCompleteNormalizedDateInput('19/06'), false);
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '19/06/2026')?.id, 'd1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '2026-06-19')?.id, 'd1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '19-06-2026')?.id, 'd1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '19 Jun 2026')?.id, 'd1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '20/06/2026'), null);

  // Editing an existing date block to match another existing date in same category is detected
  draft = updateDateBlockText(draft, 'd2', '20 Jun 2026');
  assert.equal(findAnyDuplicateDatePair(draft.dates), null);
  assert.equal(findDuplicateDateInDates(draft.dates, 'd2', '19/06/2026')?.id, 'd1');

  // Warning messages match exact category names
  assert.equal(buildDuplicateDateWarningMessage('spray'), 'This date is already added in Spray.');
  assert.equal(buildDuplicateDateWarningMessage('basal'), 'This date is already added in Basal Dose.');
  assert.equal(buildDuplicateDateWarningMessage('drip'), 'This date is already added in Drip.');

  // Save Spray and switch to Basal Dose -> same 19/06/2026 is allowed in Basal Dose and Drip
  draft = saveAndSwitchScheduleCategory(draft, 'basal', 'b1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'b1', '19/06/2026'), null);
  draft = updateDateBlockText(draft, 'b1', '19 Jun 2026');

  draft = saveAndSwitchScheduleCategory(draft, 'drip', 'dr1');
  assert.equal(findDuplicateDateInDates(draft.dates, 'dr1', '19/06/2026'), null);
});

test('duplicate product rule blocks same product in same date while allowing it on next date and other categories', () => {
  const humic: ProductRecord = {
    id: 'prod_humic',
    name: 'Humic Acid',
    doseValue: 500,
    formulation: 'Liquid',
    information: '',
    category: 'Spray',
    createdAt: 100,
    updatedAt: 100,
  };

  assert.equal(DUPLICATE_PRODUCT_WARNING_MESSAGE, 'This product is already added for this date.');

  let draft = createInitialScheduleDraft('d1', 'spray');
  draft = updateDateBlockText(draft, 'd1', '19 Jun 2026');
  draft = addProductToDateBlock(draft, 'd1', 'spray', humic, 'l1');
  assert.equal(draft.dates[0].sprayProducts.length, 1);
  assert.equal(isProductAlreadyInDateBlock(draft.dates[0], 'spray', humic), true);
  assert.equal(isProductInSelectedLines(humic, draft.dates[0].sprayProducts), true);

  // Trying to add Humic Acid again on same date d1 is strictly blocked
  draft = addProductToDateBlock(draft, 'd1', 'spray', humic, 'l2');
  assert.equal(draft.dates[0].sprayProducts.length, 1);

  // Even a different ID with exact same name on same date is blocked
  draft = addProductToDateBlock(
    draft,
    'd1',
    'spray',
    {...humic, id: 'prod_humic_dup', name: ' humic acid '},
    'l3'
  );
  assert.equal(draft.dates[0].sprayProducts.length, 1);

  // Adding Humic Acid on next date d2 IS allowed
  draft = addNextDateBlock(draft, 'd2');
  draft = updateDateBlockText(draft, 'd2', '26 Jun 2026');
  assert.equal(isProductAlreadyInDateBlock(draft.dates[1], 'spray', humic), false);
  draft = addProductToDateBlock(draft, 'd2', 'spray', humic, 'l4');
  assert.equal(draft.dates[1].sprayProducts.length, 1);

  // Adding same product name in another category (Basal / Drip) IS allowed
  draft = saveAndSwitchScheduleCategory(draft, 'drip', 'dr1');
  draft = addProductToDateBlock(draft, 'dr1', 'drip', {...humic, category: 'Drip'}, 'ldr1');
  assert.equal(draft.dates[0].dripProducts.length, 1);
});

test('filterContactsForScheduleSearch matches partial farmer names case-insensitively and returns empty when no contacts or blank query', () => {
  const contacts: ContactRecord[] = [
    {
      id: 'cnt_1',
      name: 'Ramesh Patil',
      mobile: '9823012345',
      createdAt: 1000,
      updatedAt: 1000,
    },
    {
      id: 'cnt_2',
      name: 'Ganesh Deshmukh',
      mobile: '9765432100',
      createdAt: 2000,
      updatedAt: 2000,
    },
  ];

  assert.deepEqual(filterContactsForScheduleSearch([], 'ram'), []);
  assert.deepEqual(filterContactsForScheduleSearch(contacts, ''), []);
  assert.deepEqual(filterContactsForScheduleSearch(contacts, '   '), []);

  assert.deepEqual(
    filterContactsForScheduleSearch(contacts, 'PAT').map((c) => c.id),
    ['cnt_1']
  );
  assert.deepEqual(
    filterContactsForScheduleSearch(contacts, 'esh').map((c) => c.id),
    ['cnt_1', 'cnt_2']
  );
});

test('selectContactInDraft, name override, category switch, clear selection, and A4 layout never leak mobile number onto A4 plan', () => {
  const contact: ContactRecord = {
    id: 'cnt_1',
    name: 'Ramesh Patil',
    mobile: '9823012345',
    createdAt: 1000,
    updatedAt: 1000,
  };
  const originalSnapshot = structuredClone(contact);

  let draft = createInitialScheduleDraft('d1', 'spray');
  draft = selectContactInDraft(draft, contact);
  assert.equal(draft.farmerName, 'Ramesh Patil');
  assert.equal(draft.selectedContactId, 'cnt_1');
  assert.equal(draft.selectedContactMobile, '9823012345');

  // Edit farmer name for this schedule only -> number stays, saved contact is untouched
  draft = {...draft, farmerName: 'Ramesh Patil (Plot 2)'};
  assert.equal(draft.selectedContactMobile, '9823012345');
  assert.deepEqual(contact, originalSnapshot);

  // Add product + date and switch category -> contact stays selected
  draft = updateDateBlockText(draft, 'd1', '20 Dec 2026');
  draft = addProductToDateBlock(draft, 'd1', 'spray', SAMPLE_SPRAY_POWDER, 'l1');
  const clearedCategory = clearAndSwitchScheduleCategory(draft, 'drip', 'd2');
  assert.equal(clearedCategory.selectedContactId, 'cnt_1');
  assert.equal(clearedCategory.selectedContactMobile, '9823012345');

  // Verify A4 layout plan includes only edited farmer name and NEVER mobile number
  const plan = computeA4LayoutPlan(draft, 20, (text, fontSize) => text.length * fontSize * 0.5, 100);
  assert.equal(plan.farmerLines.join(' ').includes('Ramesh Patil (Plot 2)'), true);
  assert.equal(plan.farmerLines.join(' ').includes('9823012345'), false);

  // Remove selected contact -> mobile clears, edited farmerName stays
  const removedContactDraft = clearSelectedContactInDraft(draft);
  assert.equal(removedContactDraft.farmerName, 'Ramesh Patil (Plot 2)');
  assert.equal(removedContactDraft.selectedContactId, undefined);
  assert.equal(removedContactDraft.selectedContactMobile, undefined);

  // Clear All -> createInitialScheduleDraft wipes name and contact selection
  const resetDraft = createInitialScheduleDraft('d_reset', null);
  assert.equal(resetDraft.farmerName, '');
  assert.equal(resetDraft.selectedContactId, undefined);
  assert.equal(resetDraft.selectedContactMobile, undefined);
});



