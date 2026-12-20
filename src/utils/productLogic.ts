export type FormulationType = 'Powder' | 'Liquid';
export type ProductCategory = 'Spray' | 'Drip';
export type ProductSortFilter = 'az' | 'za' | 'recent_added' | 'recent_used';

export interface ProductRecord {
  id: string;
  name: string;
  doseValue: number;
  formulation: FormulationType;
  information: string;
  category?: ProductCategory;
  lastUsedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ProductDraftInput {
  name: string;
  doseRaw: string;
  formulation: FormulationType;
  information: string;
  category?: ProductCategory | null;
}

export interface ValidateProductOptions {
  requireCategory?: boolean;
}

export type DoseBasisCategory = 'spray' | 'drip' | 'basal';

export interface DoseBasisMeta {
  /** e.g. "Dose per 200 L water" | "Dose per acre" | "Dose per plant" */
  doseBasisLabel: string;
  /** e.g. "per 200 L water" | "per acre" | "per plant" */
  perBasisPhrase: string;
  /** e.g. "/ 200 L" | "/ acre" | "/ plant" */
  shortSlashSuffix: string;
  /** e.g. "Dose in file should be per 200 L water" */
  importBoxHelperText: string;
  /** e.g. "Dose (per 200 L water)" */
  formFieldLabel: string;
}

export const DOSE_BASIS_BY_CATEGORY: Record<DoseBasisCategory, DoseBasisMeta> = {
  spray: {
    doseBasisLabel: 'Dose per 200 L water',
    perBasisPhrase: 'per 200 L water',
    shortSlashSuffix: '/ 200 L',
    importBoxHelperText: 'Dose in file should be per 200 L water',
    formFieldLabel: 'Dose (per 200 L water)',
  },
  drip: {
    doseBasisLabel: 'Dose per acre',
    perBasisPhrase: 'per acre',
    shortSlashSuffix: '/ acre',
    importBoxHelperText: 'Dose in file should be per acre',
    formFieldLabel: 'Dose (per acre)',
  },
  basal: {
    doseBasisLabel: 'Dose per plant',
    perBasisPhrase: 'per plant',
    shortSlashSuffix: '/ plant',
    importBoxHelperText: 'Dose in file should be per plant',
    formFieldLabel: 'Dose (per plant)',
  },
};

export function getDoseBasisMeta(
  category:
    | DoseBasisCategory
    | ProductCategory
    | 'Basal'
    | 'Basal Dose'
    | null
    | undefined
): DoseBasisMeta | null {
  if (!category) return null;
  const normalized = category.trim().toLowerCase();
  if (normalized === 'spray') return DOSE_BASIS_BY_CATEGORY.spray;
  if (normalized === 'drip') return DOSE_BASIS_BY_CATEGORY.drip;
  if (normalized === 'basal' || normalized === 'basal dose') return DOSE_BASIS_BY_CATEGORY.basal;
  return null;
}

export function formatCleanNumber(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(parseFloat(rounded.toFixed(3)));
}

export function formatSmartDose(doseValue: number, formulation: FormulationType): string {
  if (!Number.isFinite(doseValue) || doseValue <= 0) {
    return '';
  }

  if (formulation === 'Powder') {
    if (doseValue < 1000) {
      return `${formatCleanNumber(doseValue)} GM`;
    }
    return `${formatCleanNumber(doseValue / 1000)} KG`;
  }

  if (doseValue < 1000) {
    return `${formatCleanNumber(doseValue)} ML`;
  }
  return `${formatCleanNumber(doseValue / 1000)} LTR`;
}

export const DOSE_VALUE_ERROR_MESSAGE = 'Dose cannot be 0. Please enter a valid dose.';
export const CATEGORY_REQUIRED_ERROR_MESSAGE = 'Please select Spray or Drip first.';

export function isValidPositiveDoseRaw(doseRaw: string): boolean {
  const trimmed = doseRaw.trim();
  if (!trimmed) {
    return false;
  }
  const doseValue = Number(trimmed);
  return Number.isFinite(doseValue) && doseValue > 0;
}

export function validateProductInput(
  input: ProductDraftInput,
  options: ValidateProductOptions = {}
):
  | {
      ok: true;
      name: string;
      doseValue: number;
      formulation: FormulationType;
      information: string;
      category?: ProductCategory;
    }
  | {ok: false; error: string; field?: 'category' | 'name' | 'dose' | 'formulation'} {
  if (options.requireCategory) {
    if (input.category !== 'Spray' && input.category !== 'Drip') {
      return {ok: false, field: 'category', error: CATEGORY_REQUIRED_ERROR_MESSAGE};
    }
  }

  const name = input.name.trim();
  if (!name) {
    return {ok: false, field: 'name', error: 'Please enter a product name.'};
  }

  if (!isValidPositiveDoseRaw(input.doseRaw)) {
    return {ok: false, field: 'dose', error: DOSE_VALUE_ERROR_MESSAGE};
  }
  const doseValue = Number(input.doseRaw.trim());

  if (input.formulation !== 'Powder' && input.formulation !== 'Liquid') {
    return {ok: false, field: 'formulation', error: 'Please select Powder or Liquid formulation.'};
  }

  const category =
    input.category === 'Spray' || input.category === 'Drip' ? input.category : undefined;

  return {
    ok: true,
    name,
    doseValue,
    formulation: input.formulation,
    information: input.information.trim(),
    ...(category ? {category} : {}),
  };
}

export function applyRecordUpdate(
  records: readonly ProductRecord[],
  updated: ProductRecord
): ProductRecord[] {
  return records.map((item) => (item.id === updated.id ? updated : item));
}

export function removeRecordById(
  records: readonly ProductRecord[],
  id: string
): ProductRecord[] {
  return records.filter((item) => item.id !== id);
}

export function filterAndSortCatalog(
  records: readonly ProductRecord[],
  searchQuery: string,
  sortBy: ProductSortFilter
): ProductRecord[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = normalizedQuery
    ? records.filter((item) => item.name.toLowerCase().includes(normalizedQuery))
    : [...records];

  filtered.sort((a, b) => {
    switch (sortBy) {
      case 'az': {
        const cmp = a.name.localeCompare(b.name, undefined, {sensitivity: 'base'});
        return cmp !== 0 ? cmp : b.createdAt - a.createdAt;
      }
      case 'za': {
        const cmp = b.name.localeCompare(a.name, undefined, {sensitivity: 'base'});
        return cmp !== 0 ? cmp : b.createdAt - a.createdAt;
      }
      case 'recent_used': {
        const aUsed =
          typeof a.lastUsedAt === 'number' && Number.isFinite(a.lastUsedAt) && a.lastUsedAt > 0
            ? a.lastUsedAt
            : 0;
        const bUsed =
          typeof b.lastUsedAt === 'number' && Number.isFinite(b.lastUsedAt) && b.lastUsedAt > 0
            ? b.lastUsedAt
            : 0;
        if (aUsed > 0 && bUsed > 0) {
          return bUsed !== aUsed ? bUsed - aUsed : b.createdAt - a.createdAt;
        }
        if (aUsed > 0) return -1;
        if (bUsed > 0) return 1;
        return b.createdAt - a.createdAt;
      }
      case 'recent_added':
      default:
        return b.createdAt - a.createdAt;
    }
  });

  return filtered;
}

export function partitionProductsByCategory(records: readonly ProductRecord[]): {
  spray: ProductRecord[];
  drip: ProductRecord[];
  uncategorized: ProductRecord[];
} {
  const spray: ProductRecord[] = [];
  const drip: ProductRecord[] = [];
  const uncategorized: ProductRecord[] = [];

  for (const item of records) {
    if (item.category === 'Spray') {
      spray.push(item);
    } else if (item.category === 'Drip') {
      drip.push(item);
    } else {
      uncategorized.push(item);
    }
  }

  return {spray, drip, uncategorized};
}

export type CatalogDuplicateCategory = ProductCategory | 'Basal Dose';

export function normalizeProductNameForMatch(name: string): string {
  return name.normalize('NFC').trim().toLowerCase();
}

export function buildDuplicateProductNameMessage(category: CatalogDuplicateCategory): string {
  return `This product is already saved in ${category}.`;
}

export function findDuplicateCatalogItemByName(
  records: readonly ProductRecord[],
  candidateName: string,
  options: {category?: ProductCategory; excludeId?: string} = {}
): ProductRecord | null {
  const targetKey = normalizeProductNameForMatch(candidateName);
  if (!targetKey) return null;

  for (const item of records) {
    if (options.excludeId && item.id === options.excludeId) {
      continue;
    }
    if (options.category && item.category !== options.category) {
      continue;
    }
    if (normalizeProductNameForMatch(item.name) === targetKey) {
      return item;
    }
  }

  return null;
}

export const DEFAULT_SAVED_LIST_LIMIT = 5;

export interface CollapsedCatalogSlice {
  visibleItems: ProductRecord[];
  totalCount: number;
  canToggle: boolean;
  isExpanded: boolean;
}

export function sliceCatalogForDisplay(
  items: readonly ProductRecord[],
  isExpanded: boolean,
  limit: number = DEFAULT_SAVED_LIST_LIMIT
): CollapsedCatalogSlice {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : DEFAULT_SAVED_LIST_LIMIT;
  const totalCount = items.length;
  const canToggle = totalCount > safeLimit;

  if (!canToggle || isExpanded) {
    return {
      visibleItems: items.slice(),
      totalCount,
      canToggle,
      isExpanded: canToggle ? Boolean(isExpanded) : false,
    };
  }

  return {
    visibleItems: items.slice(0, safeLimit),
    totalCount,
    canToggle: true,
    isExpanded: false,
  };
}
