import type {ContactRecord} from './contactLogic';
import {
  filterAndSortCatalog,
  formatCleanNumber,
  formatSmartDose,
  type FormulationType,
  type ProductRecord,
  type ProductSortFilter,
} from './productLogic';

export type ScheduleChannel = 'spray' | 'basal' | 'drip';
export type ScheduleCategory = ScheduleChannel;

export interface ScheduleLineItem {
  lineId: string;
  sourceId: string;
  name: string;
  originalDoseValue: number;
  doseValue: number;
  doseRaw: string;
  formulation: FormulationType;
  information: string;
}

export interface ScheduleDateBlock {
  id: string;
  dateText: string;
  sprayProducts: ScheduleLineItem[];
  basalProducts: ScheduleLineItem[];
  dripProducts: ScheduleLineItem[];
}

export type SavedScheduleSections = Partial<Record<ScheduleCategory, ScheduleDateBlock[]>>;

export const CATEGORY_FIXED_ORDER: readonly ScheduleCategory[] = ['spray', 'basal', 'drip'];

export interface ScheduleDraft {
  farmerName: string;
  selectedContactId?: string | null;
  selectedContactMobile?: string | null;
  category: ScheduleCategory | null;
  dates: ScheduleDateBlock[];
  basalDoses: ScheduleLineItem[];
  savedSections?: SavedScheduleSections;
}

export type LineScope =
  | {kind: 'date'; dateId: string; channel: ScheduleChannel}
  | {kind: 'basal'};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatCalendarDateForInput(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return isoDate;
  }
  return `${String(day).padStart(2, '0')} ${MONTHS_SHORT[monthIdx]} ${year}`;
}

export function normalizeScheduleDateDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')} ${MONTHS_SHORT[monthIdx]} ${year}`;
    }
  }
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const monthIdx = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    if (monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')} ${MONTHS_SHORT[monthIdx]} ${year}`;
    }
  }
  return raw;
}

export function createEmptyDateBlock(id: string): ScheduleDateBlock {
  return {
    id,
    dateText: '',
    sprayProducts: [],
    basalProducts: [],
    dripProducts: [],
  };
}

export function createInitialScheduleDraft(
  firstDateId: string,
  category: ScheduleCategory | null = null
): ScheduleDraft {
  return {
    farmerName: '',
    category,
    dates: [createEmptyDateBlock(firstDateId)],
    basalDoses: [],
    savedSections: {},
  };
}

export function createScheduleLineItem(product: ProductRecord, lineId: string): ScheduleLineItem {
  return {
    lineId,
    sourceId: product.id,
    name: product.name,
    originalDoseValue: product.doseValue,
    doseValue: product.doseValue,
    doseRaw: formatCleanNumber(product.doseValue),
    formulation: product.formulation,
    information: product.information,
  };
}

export function getDateBlockChannelItems(
  dateBlock: ScheduleDateBlock,
  channel: ScheduleChannel
): ScheduleLineItem[] {
  if (channel === 'spray') return dateBlock.sprayProducts;
  if (channel === 'basal') return dateBlock.basalProducts ?? [];
  return dateBlock.dripProducts;
}

function setDateBlockChannelItems(
  dateBlock: ScheduleDateBlock,
  channel: ScheduleChannel,
  items: ScheduleLineItem[]
): ScheduleDateBlock {
  if (channel === 'spray') return {...dateBlock, sprayProducts: items};
  if (channel === 'basal') return {...dateBlock, basalProducts: items};
  return {...dateBlock, dripProducts: items};
}

export function addNextDateBlock(draft: ScheduleDraft, newDateId: string): ScheduleDraft {
  return {
    ...draft,
    dates: [...draft.dates, createEmptyDateBlock(newDateId)],
  };
}

export function removeDateBlock(draft: ScheduleDraft, dateId: string): ScheduleDraft {
  if (draft.dates.length <= 1) {
    return draft;
  }
  return {
    ...draft,
    dates: draft.dates.filter((d) => d.id !== dateId),
  };
}

export function updateDateBlockText(
  draft: ScheduleDraft,
  dateId: string,
  dateText: string
): ScheduleDraft {
  return {
    ...draft,
    dates: draft.dates.map((d) => (d.id === dateId ? {...d, dateText} : d)),
  };
}

export function normalizeDateComparisonKey(raw: string): string {
  const normalized = normalizeScheduleDateDisplay(raw).trim().replace(/\s+/g, ' ').toLowerCase();
  return normalized;
}

export function isCompleteNormalizedDateInput(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) return true;
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(trimmed)) return true;
  if (/^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/.test(trimmed)) return true;
  return false;
}

export function findDuplicateDateInDates(
  dates: readonly ScheduleDateBlock[],
  excludeDateId: string,
  candidateRaw: string
): ScheduleDateBlock | null {
  const key = normalizeDateComparisonKey(candidateRaw);
  if (!key) return null;
  return (
    dates.find((d) => d.id !== excludeDateId && normalizeDateComparisonKey(d.dateText) === key) ??
    null
  );
}

export function findAnyDuplicateDatePair(
  dates: readonly ScheduleDateBlock[]
): {first: ScheduleDateBlock; duplicate: ScheduleDateBlock} | null {
  const seen = new Map<string, ScheduleDateBlock>();
  for (const d of dates) {
    const key = normalizeDateComparisonKey(d.dateText);
    if (!key) continue;
    const existing = seen.get(key);
    if (existing) {
      return {first: existing, duplicate: d};
    }
    seen.set(key, d);
  }
  return null;
}

export function buildDuplicateDateWarningMessage(category: ScheduleCategory | null): string {
  const label = getScheduleCategoryLabel(category);
  return `This date is already added in ${label}.`;
}

export const DUPLICATE_PRODUCT_WARNING_MESSAGE = 'This product is already added for this date.';

function normalizeProductNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isProductInSelectedLines(
  product: Pick<ProductRecord, 'id' | 'name'>,
  lines: readonly ScheduleLineItem[]
): boolean {
  const targetNameKey = normalizeProductNameKey(product.name);
  return lines.some(
    (item) =>
      item.sourceId === product.id ||
      (targetNameKey.length > 0 && normalizeProductNameKey(item.name) === targetNameKey)
  );
}

export function isProductAlreadyInDateBlock(
  dateBlock: ScheduleDateBlock | undefined,
  channel: ScheduleChannel,
  product: Pick<ProductRecord, 'id' | 'name'>
): boolean {
  if (!dateBlock) return false;
  return isProductInSelectedLines(product, getDateBlockChannelItems(dateBlock, channel));
}

export function addProductToDateBlock(
  draft: ScheduleDraft,
  dateId: string,
  channel: ScheduleChannel,
  product: ProductRecord,
  lineId: string
): ScheduleDraft {
  const targetBlock = draft.dates.find((d) => d.id === dateId);
  if (isProductAlreadyInDateBlock(targetBlock, channel, product)) {
    return draft;
  }
  const newLine = createScheduleLineItem(product, lineId);
  return {
    ...draft,
    dates: draft.dates.map((d) => {
      if (d.id !== dateId) return d;
      return setDateBlockChannelItems(d, channel, [
        ...getDateBlockChannelItems(d, channel),
        newLine,
      ]);
    }),
  };
}

export function addBasalToDraft(
  draft: ScheduleDraft,
  basalProduct: ProductRecord,
  lineId: string
): ScheduleDraft {
  const newLine = createScheduleLineItem(basalProduct, lineId);
  return {
    ...draft,
    basalDoses: [...draft.basalDoses, newLine],
  };
}

function mapLineTemporaryDose(item: ScheduleLineItem, rawValue: string): ScheduleLineItem {
  const trimmed = rawValue.trim();
  const parsed = Number(trimmed);
  const valid = trimmed !== '' && Number.isFinite(parsed) && parsed > 0;
  return {
    ...item,
    doseRaw: rawValue,
    doseValue: valid ? parsed : 0,
  };
}

export function updateLineTemporaryDose(
  draft: ScheduleDraft,
  scope: LineScope,
  lineId: string,
  rawValue: string
): ScheduleDraft {
  if (scope.kind === 'basal') {
    return {
      ...draft,
      basalDoses: draft.basalDoses.map((item) =>
        item.lineId === lineId ? mapLineTemporaryDose(item, rawValue) : item
      ),
    };
  }

  return {
    ...draft,
    dates: draft.dates.map((d) => {
      if (d.id !== scope.dateId) return d;
      const updated = getDateBlockChannelItems(d, scope.channel).map((item) =>
        item.lineId === lineId ? mapLineTemporaryDose(item, rawValue) : item
      );
      return setDateBlockChannelItems(d, scope.channel, updated);
    }),
  };
}

export function resetLineDoseToOriginal(
  draft: ScheduleDraft,
  scope: LineScope,
  lineId: string
): ScheduleDraft {
  const resetItem = (item: ScheduleLineItem): ScheduleLineItem =>
    item.lineId === lineId
      ? {
          ...item,
          doseValue: item.originalDoseValue,
          doseRaw: formatCleanNumber(item.originalDoseValue),
        }
      : item;

  if (scope.kind === 'basal') {
    return {
      ...draft,
      basalDoses: draft.basalDoses.map(resetItem),
    };
  }

  return {
    ...draft,
    dates: draft.dates.map((d) => {
      if (d.id !== scope.dateId) return d;
      const updated = getDateBlockChannelItems(d, scope.channel).map(resetItem);
      return setDateBlockChannelItems(d, scope.channel, updated);
    }),
  };
}

export function removeLineFromDraft(
  draft: ScheduleDraft,
  scope: LineScope,
  lineId: string
): ScheduleDraft {
  if (scope.kind === 'basal') {
    return {
      ...draft,
      basalDoses: draft.basalDoses.filter((item) => item.lineId !== lineId),
    };
  }

  return {
    ...draft,
    dates: draft.dates.map((d) => {
      if (d.id !== scope.dateId) return d;
      const updated = getDateBlockChannelItems(d, scope.channel).filter(
        (item) => item.lineId !== lineId
      );
      return setDateBlockChannelItems(d, scope.channel, updated);
    }),
  };
}

export function isLineDoseValid(item: ScheduleLineItem): boolean {
  const trimmed = item.doseRaw.trim();
  if (!trimmed) return false;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed > 0 && Number.isFinite(item.doseValue) && item.doseValue > 0;
}

export function isLineDoseModified(item: ScheduleLineItem): boolean {
  return Math.abs(item.doseValue - item.originalDoseValue) > 1e-9;
}

export function getLineDisplayDose(item: ScheduleLineItem): string {
  return formatSmartDose(item.doseValue, item.formulation);
}

export function filterStrictCategoryProducts(
  products: readonly ProductRecord[],
  basalDoses: readonly ProductRecord[],
  category: ScheduleCategory | null
): ProductRecord[] {
  if (category === 'spray') {
    return products.filter((p) => p.category === 'Spray');
  }
  if (category === 'drip') {
    return products.filter((p) => p.category === 'Drip');
  }
  if (category === 'basal') {
    return [...basalDoses];
  }
  return [];
}

export function searchAndSortScheduleProducts(
  products: readonly ProductRecord[],
  basalDoses: readonly ProductRecord[],
  category: ScheduleCategory | null,
  searchQuery: string,
  sortBy: ProductSortFilter
): ProductRecord[] {
  const strictList = filterStrictCategoryProducts(products, basalDoses, category);
  return filterAndSortCatalog(strictList, searchQuery, sortBy);
}

function cloneDateBlocks(dates: readonly ScheduleDateBlock[]): ScheduleDateBlock[] {
  return dates.map((d) => ({
    id: d.id,
    dateText: d.dateText,
    sprayProducts: d.sprayProducts.map((item) => ({...item})),
    basalProducts: (d.basalProducts ?? []).map((item) => ({...item})),
    dripProducts: d.dripProducts.map((item) => ({...item})),
  }));
}

function hasDateBlocksContentForCategory(
  dates: readonly ScheduleDateBlock[],
  category: ScheduleCategory
): boolean {
  if (dates.length > 1) return true;
  return dates.some(
    (d) =>
      d.dateText.trim().length > 0 ||
      getDateBlockChannelItems(d, category).length > 0
  );
}

function areDateBlocksEqualForCategory(
  a: readonly ScheduleDateBlock[],
  b: readonly ScheduleDateBlock[],
  category: ScheduleCategory
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].dateText !== b[i].dateText) return false;
    const itemsA = getDateBlockChannelItems(a[i], category);
    const itemsB = getDateBlockChannelItems(b[i], category);
    if (itemsA.length !== itemsB.length) return false;
    for (let j = 0; j < itemsA.length; j += 1) {
      if (
        itemsA[j].lineId !== itemsB[j].lineId ||
        itemsA[j].sourceId !== itemsB[j].sourceId ||
        itemsA[j].doseValue !== itemsB[j].doseValue ||
        itemsA[j].doseRaw !== itemsB[j].doseRaw
      ) {
        return false;
      }
    }
  }
  return true;
}

export function getSavedCategoriesInOrder(draft: ScheduleDraft): ScheduleCategory[] {
  const saved = draft.savedSections ?? {};
  return CATEGORY_FIXED_ORDER.filter((cat) => {
    const blocks = saved[cat];
    return Array.isArray(blocks) && blocks.length > 0 && hasDateBlocksContentForCategory(blocks, cat);
  });
}

export function isCategorySaved(draft: ScheduleDraft, category: ScheduleCategory): boolean {
  const blocks = draft.savedSections?.[category];
  return Array.isArray(blocks) && blocks.length > 0 && hasDateBlocksContentForCategory(blocks, category);
}

export interface ScheduleDoseIssue {
  category: ScheduleCategory;
  categoryLabel: string;
  dateLabel: string;
  productName: string;
  reason: 'zero' | 'empty';
  message: string;
}

function buildDoseIssue(
  category: ScheduleCategory,
  dateLabel: string,
  item: ScheduleLineItem
): ScheduleDoseIssue {
  const categoryLabel = getScheduleCategoryLabel(category);
  const isEmpty = item.doseRaw.trim() === '';
  const reason: 'zero' | 'empty' = isEmpty ? 'empty' : 'zero';
  const doseStateText = isEmpty ? 'empty' : '0';
  return {
    category,
    categoryLabel,
    dateLabel,
    productName: item.name,
    reason,
    message: `Warning: ${categoryLabel} - ${dateLabel} - ${item.name} dose is ${doseStateText}. Please enter a valid dose.`,
  };
}

export function getScheduleZeroOrEmptyDoseIssues(
  draft: ScheduleDraft,
  options: {scope?: 'all' | 'current'} = {}
): ScheduleDoseIssue[] {
  const scope = options.scope ?? 'all';
  const issues: ScheduleDoseIssue[] = [];

  if (scope === 'current') {
    if (!draft.category) return [];
    const cat = draft.category;
    draft.dates.forEach((dateBlock, idx) => {
      const dateLabel = dateBlock.dateText.trim() || `Date ${idx + 1}`;
      for (const item of getDateBlockChannelItems(dateBlock, cat)) {
        if (!isLineDoseValid(item)) {
          issues.push(buildDoseIssue(cat, dateLabel, item));
        }
      }
    });
    return issues;
  }

  const sections = getEffectiveCategorySections(draft);
  for (const sec of sections) {
    sec.dates.forEach((dateBlock, idx) => {
      const dateLabel = dateBlock.dateText.trim() || `Date ${idx + 1}`;
      for (const item of getDateBlockChannelItems(dateBlock, sec.category)) {
        if (!isLineDoseValid(item)) {
          issues.push(buildDoseIssue(sec.category, dateLabel, item));
        }
      }
    });
  }

  if (!sections.some((sec) => sec.category === 'basal') && draft.basalDoses.length > 0) {
    for (const item of draft.basalDoses) {
      if (!isLineDoseValid(item)) {
        issues.push(buildDoseIssue('basal', 'Basal Schedule', item));
      }
    }
  }

  return issues;
}

export const MISSING_DATE_BEFORE_PREVIEW_MESSAGE = 'Please select a date before preview.';

export interface MissingScheduleDateInfo {
  category: ScheduleCategory;
  dateId: string;
}

export function findMissingScheduleDate(draft: ScheduleDraft): MissingScheduleDateInfo | null {
  const sections = getEffectiveCategorySections(draft);
  if (sections.length === 0) {
    return null;
  }

  // First check any date block that has products selected but no date entered
  for (const sec of sections) {
    for (const block of sec.dates) {
      if (
        getDateBlockChannelItems(block, sec.category).length > 0 &&
        block.dateText.trim().length === 0
      ) {
        return {category: sec.category, dateId: block.id};
      }
    }
  }

  // Also block preview if no date at all is selected across the active schedule
  if (getAllScheduleDatesAcrossDraft(draft).length === 0) {
    const activeSection =
      (draft.category ? sections.find((sec) => sec.category === draft.category) : undefined) ??
      sections[0];
    const firstBlock = activeSection?.dates[0];
    if (activeSection && firstBlock) {
      return {category: activeSection.category, dateId: firstBlock.id};
    }
  }

  return null;
}

export type SchedulePreviewValidationResult =
  | {ok: true}
  | {
      ok: false;
      error: string;
      field?: 'farmer' | 'category' | 'date';
      missingDateCategory?: ScheduleCategory;
      missingDateId?: string;
    };

export function validateScheduleBeforePreview(
  draft: ScheduleDraft
): SchedulePreviewValidationResult {
  const hasFarmer = draft.farmerName.trim().length > 0;
  const hasCurrentCategory =
    draft.category === 'spray' || draft.category === 'basal' || draft.category === 'drip';
  const hasSavedCategory = getSavedCategoriesInOrder(draft).length > 0;
  const hasCategory = hasCurrentCategory || hasSavedCategory;

  if (!hasFarmer && !hasCategory) {
    return {
      ok: false,
      field: 'farmer',
      error: 'Please enter Farmer Name and select a category (Spray, Basal Dose, or Drip) first.',
    };
  }
  if (!hasFarmer) {
    return {
      ok: false,
      field: 'farmer',
      error: 'Please enter Farmer Name before generating A4 preview.',
    };
  }
  if (!hasCategory) {
    return {
      ok: false,
      field: 'category',
      error: 'Please select Spray, Basal Dose, or Drip category before generating A4 preview.',
    };
  }

  const missingDate = findMissingScheduleDate(draft);
  if (missingDate) {
    return {
      ok: false,
      field: 'date',
      error: MISSING_DATE_BEFORE_PREVIEW_MESSAGE,
      missingDateCategory: missingDate.category,
      missingDateId: missingDate.dateId,
    };
  }

  return {ok: true};
}

export function hasScheduleCategoryProgress(draft: ScheduleDraft): boolean {
  if (draft.dates.length > 1 || draft.basalDoses.length > 0) {
    return true;
  }
  return draft.dates.some(
    (d) =>
      d.dateText.trim().length > 0 ||
      d.sprayProducts.length > 0 ||
      (d.basalProducts ?? []).length > 0 ||
      d.dripProducts.length > 0
  );
}

export function hasUnsavedCategoryProgress(draft: ScheduleDraft): boolean {
  if (!draft.category) return false;
  const savedBlocks = draft.savedSections?.[draft.category];
  if (!savedBlocks || savedBlocks.length === 0) {
    return hasScheduleCategoryProgress(draft);
  }
  return !areDateBlocksEqualForCategory(draft.dates, savedBlocks, draft.category);
}

export function commitCurrentCategoryToDraft(draft: ScheduleDraft): ScheduleDraft {
  if (!draft.category) return draft;
  const currentCat = draft.category;
  const nextSaved: SavedScheduleSections = {...(draft.savedSections ?? {})};

  if (hasDateBlocksContentForCategory(draft.dates, currentCat)) {
    nextSaved[currentCat] = cloneDateBlocks(draft.dates);
  }

  return {
    ...draft,
    savedSections: nextSaved,
  };
}

export function saveAndSwitchScheduleCategory(
  draft: ScheduleDraft,
  nextCategory: ScheduleCategory,
  freshDateId: string
): ScheduleDraft {
  const committed = commitCurrentCategoryToDraft(draft);
  const nextSaved = committed.savedSections ?? {};
  const existingTarget = nextSaved[nextCategory];

  return {
    ...committed,
    category: nextCategory,
    dates:
      existingTarget && existingTarget.length > 0
        ? cloneDateBlocks(existingTarget)
        : [createEmptyDateBlock(freshDateId)],
    basalDoses: [],
  };
}

export function clearAndSwitchScheduleCategory(
  draft: ScheduleDraft,
  nextCategory: ScheduleCategory,
  freshDateId: string
): ScheduleDraft {
  // Keeps all already-saved sections for other categories untouched, clears only current unsaved form
  const nextSaved: SavedScheduleSections = {...(draft.savedSections ?? {})};
  const existingTarget = nextSaved[nextCategory];

  return {
    farmerName: draft.farmerName,
    ...(draft.selectedContactId ? {selectedContactId: draft.selectedContactId} : {}),
    ...(draft.selectedContactMobile ? {selectedContactMobile: draft.selectedContactMobile} : {}),
    category: nextCategory,
    dates:
      existingTarget && existingTarget.length > 0
        ? cloneDateBlocks(existingTarget)
        : [createEmptyDateBlock(freshDateId)],
    basalDoses: [],
    savedSections: nextSaved,
  };
}

export function switchScheduleCategoryDirect(
  draft: ScheduleDraft,
  nextCategory: ScheduleCategory,
  freshDateId: string
): ScheduleDraft {
  const nextSaved: SavedScheduleSections = {...(draft.savedSections ?? {})};
  const existingTarget = nextSaved[nextCategory];

  return {
    ...draft,
    category: nextCategory,
    dates:
      existingTarget && existingTarget.length > 0
        ? cloneDateBlocks(existingTarget)
        : [createEmptyDateBlock(freshDateId)],
    basalDoses: [],
    savedSections: nextSaved,
  };
}

export function deleteSavedCategoryFromDraft(
  draft: ScheduleDraft,
  categoryToDelete: ScheduleCategory,
  freshDateId: string
): ScheduleDraft {
  const nextSaved: SavedScheduleSections = {...(draft.savedSections ?? {})};
  delete nextSaved[categoryToDelete];

  if (draft.category === categoryToDelete) {
    return {
      ...draft,
      category: null,
      dates: [createEmptyDateBlock(freshDateId)],
      basalDoses: [],
      savedSections: nextSaved,
    };
  }

  return {
    ...draft,
    savedSections: nextSaved,
  };
}

export interface EffectiveCategorySection {
  category: ScheduleCategory;
  dates: ScheduleDateBlock[];
  isSaved: boolean;
  isCurrent: boolean;
}

export function getEffectiveCategorySections(
  draft: ScheduleDraft
): EffectiveCategorySection[] {
  const saved = draft.savedSections ?? {};
  const result: EffectiveCategorySection[] = [];

  for (const cat of CATEGORY_FIXED_ORDER) {
    const isCurrent = draft.category === cat;
    const savedBlocks = saved[cat];
    const hasSaved = Boolean(
      savedBlocks && savedBlocks.length > 0 && hasDateBlocksContentForCategory(savedBlocks, cat)
    );

    if (isCurrent) {
      const hasCurrentContent = hasDateBlocksContentForCategory(draft.dates, cat);
      const anyOtherSaved = CATEGORY_FIXED_ORDER.some(
        (other) => other !== cat && Boolean(saved[other]?.length)
      );
      if (hasCurrentContent || !anyOtherSaved) {
        result.push({
          category: cat,
          dates: draft.dates,
          isSaved: hasSaved,
          isCurrent: true,
        });
      }
    } else if (hasSaved && savedBlocks) {
      result.push({
        category: cat,
        dates: savedBlocks,
        isSaved: true,
        isCurrent: false,
      });
    }
  }

  return result;
}

export function getAllScheduleDatesAcrossDraft(draft: ScheduleDraft): string[] {
  const sections = getEffectiveCategorySections(draft);
  const dates: string[] = [];
  if (sections.length > 0) {
    for (const sec of sections) {
      for (const block of sec.dates) {
        const normalized = normalizeScheduleDateDisplay(block.dateText).trim();
        if (normalized.length > 0) {
          dates.push(normalized);
        }
      }
    }
  } else {
    for (const block of draft.dates) {
      const normalized = normalizeScheduleDateDisplay(block.dateText).trim();
      if (normalized.length > 0) {
        dates.push(normalized);
      }
    }
  }
  return dates;
}

export function getFirstScheduleDateAcrossDraft(draft: ScheduleDraft): string {
  const dates = getAllScheduleDatesAcrossDraft(draft);
  return dates[0] ?? '';
}

export interface HistoryCategoryMetadata {
  primaryCategory: ScheduleCategory | null;
  categories: ScheduleCategory[];
  scheduleDates: string[];
  categoryDates: Array<{category: ScheduleCategory; date: string}>;
  totalDateCount: number;
}

export function buildHistoryCategoryMetadata(draft: ScheduleDraft): HistoryCategoryMetadata {
  const sections = getEffectiveCategorySections(draft);
  const nonEmptySections = sections.filter((sec) =>
    sec.dates.some(
      (d) =>
        d.dateText.trim().length > 0 ||
        getDateBlockChannelItems(d, sec.category).length > 0
    )
  );
  const resolvedSections = nonEmptySections.length > 0 ? nonEmptySections : sections;

  const categories = resolvedSections.map((sec) => sec.category);
  const categoryDates: Array<{category: ScheduleCategory; date: string}> = [];

  for (const sec of resolvedSections) {
    for (const block of sec.dates) {
      const normalized = normalizeScheduleDateDisplay(block.dateText).trim();
      if (normalized.length > 0) {
        categoryDates.push({category: sec.category, date: normalized});
      }
    }
  }

  const scheduleDates =
    categoryDates.length > 0
      ? categoryDates.map((entry) => entry.date)
      : getAllScheduleDatesAcrossDraft(draft);

  const totalDateCount =
    resolvedSections.length > 0
      ? resolvedSections.reduce((sum, sec) => sum + sec.dates.length, 0)
      : draft.dates.length;

  return {
    primaryCategory: categories[0] ?? draft.category ?? null,
    categories,
    scheduleDates,
    categoryDates,
    totalDateCount,
  };
}

export function getScheduleCategoryLabel(category: ScheduleCategory | null): string {
  if (category === 'spray') return 'Spray';
  if (category === 'basal') return 'Basal Dose';
  if (category === 'drip') return 'Drip';
  return 'Not Selected';
}

export function formatPickerProductLabel(product: ProductRecord): string {
  return `${product.name} - ${formatSmartDose(product.doseValue, product.formulation)}`;
}

export function collectUsedCatalogIds(draft: ScheduleDraft): {
  productIds: string[];
  basalIds: string[];
} {
  const productSet = new Set<string>();
  const basalSet = new Set<string>();

  const sections = getEffectiveCategorySections(draft);
  for (const sec of sections) {
    for (const dateBlock of sec.dates) {
      const items = getDateBlockChannelItems(dateBlock, sec.category);
      for (const item of items) {
        if (!item.sourceId) continue;
        if (sec.category === 'basal') {
          basalSet.add(item.sourceId);
        } else {
          productSet.add(item.sourceId);
        }
      }
    }
  }

  for (const item of draft.basalDoses) {
    if (item.sourceId) {
      basalSet.add(item.sourceId);
    }
  }

  return {
    productIds: Array.from(productSet),
    basalIds: Array.from(basalSet),
  };
}

export function filterContactsForScheduleSearch(
  contacts: readonly ContactRecord[],
  query: string
): ContactRecord[] {
  if (contacts.length === 0) return [];
  const normalizedQuery = query.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!normalizedQuery) return [];

  return contacts.filter((contact) =>
    contact.name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase().includes(normalizedQuery)
  );
}

export function selectContactInDraft(
  draft: ScheduleDraft,
  contact: Pick<ContactRecord, 'id' | 'name' | 'mobile'>
): ScheduleDraft {
  return {
    ...draft,
    farmerName: contact.name,
    selectedContactId: contact.id,
    selectedContactMobile: contact.mobile,
  };
}

export function clearSelectedContactInDraft(draft: ScheduleDraft): ScheduleDraft {
  const {selectedContactId: _id, selectedContactMobile: _mobile, ...rest} = draft;
  return rest;
}


