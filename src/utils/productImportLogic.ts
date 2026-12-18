import type * as XLSXTypes from 'xlsx';
import {
  DOSE_BASIS_BY_CATEGORY,
  type FormulationType,
  type ProductCategory,
  type ProductRecord,
} from './productLogic';

export type ProductImportCategory = 'spray' | 'basal' | 'drip';
export type DuplicateImportHandling = 'skip' | 'update';

export interface ProductImportBoxConfig {
  category: ProductImportCategory;
  boxTitle: string;
  previewHeading: string;
  doseBasisLabel: string;
  importBoxHelperText: string;
  sampleFileName: string;
  sampleCsvContent: string;
}

export interface ImportedProductPreviewRow {
  id: string;
  name: string;
  dose: string;
  unit: string;
}

export interface AnnotatedImportPreviewRow extends ImportedProductPreviewRow {
  isDuplicate: boolean;
  duplicateSource: 'existing' | 'in-file' | null;
  existingRecord: ProductRecord | null;
}

export interface ImportCatalogAddInput {
  name: string;
  doseValue: number;
  formulation: FormulationType;
  information: string;
  category?: ProductCategory;
}

export interface ImportCatalogUpdateInput {
  existing: ProductRecord;
  doseValue: number;
  formulation: FormulationType;
}

export interface ProductImportPlan {
  storeKind: 'products' | 'basal';
  recordsToAdd: ImportCatalogAddInput[];
  recordsToUpdate: ImportCatalogUpdateInput[];
  addedCount: number;
  skippedCount: number;
  updatedCount: number;
}

export interface ProductImportParseResult {
  rows: ImportedProductPreviewRow[];
  hasValidStructure: boolean;
  exceededMaxRows?: boolean;
  recognizedColumns: {
    nameHeader: string | null;
    doseHeader: string | null;
    unitHeader: string | null;
  };
}

export const MAX_IMPORT_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_PRODUCT_ROWS = 5000;

export const FILE_TOO_LARGE_MESSAGE =
  'File is too large. Please use a file smaller than 5 MB.';
export const TOO_MANY_PRODUCTS_MESSAGE =
  'Too many products in this file (max 5000).';
export const FILE_READ_FAILED_MESSAGE =
  'Could not read the selected file. Please try selecting it again from Files or Downloads.';

export const NO_PRODUCTS_FOUND_MESSAGE =
  'No products found in this file. Please check the format or download the Sample File.';

export const BROWSER_PRODUCT_IMPORT_ACCEPT = [
  '.csv',
  '.xlsx',
  '.xls',
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'application/x-csv',
  'text/x-comma-separated-values',
  'text/x-csv',
  'application/vnd.ms-excel',
  'application/msexcel',
  'application/x-msexcel',
  'application/x-ms-excel',
  'application/x-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
].join(',');

export const ANDROID_PRODUCT_IMPORT_ACCEPT = [
  BROWSER_PRODUCT_IMPORT_ACCEPT,
  'text/plain',
  'application/octet-stream',
].join(',');

export function getProductImportAcceptValue(isNativePlatform: boolean): string {
  return isNativePlatform ? ANDROID_PRODUCT_IMPORT_ACCEPT : BROWSER_PRODUCT_IMPORT_ACCEPT;
}

export const ALREADY_EXISTS_LABEL = 'Already exists';

export const SUPPORTED_IMPORT_UNITS = ['ml', 'ltr', 'gm', 'kg'] as const;
export type SupportedImportUnit = (typeof SUPPORTED_IMPORT_UNITS)[number];

export const PRODUCT_IMPORT_BOXES: readonly ProductImportBoxConfig[] = [
  {
    category: 'spray',
    boxTitle: 'Spray Products',
    previewHeading: 'Import Spray Products',
    doseBasisLabel: DOSE_BASIS_BY_CATEGORY.spray.doseBasisLabel,
    importBoxHelperText: DOSE_BASIS_BY_CATEGORY.spray.importBoxHelperText,
    sampleFileName: 'spray-sample.csv',
    sampleCsvContent: [
      'Name,Dose,Unit',
      'Score Fungicide,100,ml',
      'Saaf Powder,400,gm',
      'Neem Oil,500,ml',
    ].join('\r\n'),
  },
  {
    category: 'basal',
    boxTitle: 'Basal Dose Products',
    previewHeading: 'Import Basal Dose Products',
    doseBasisLabel: DOSE_BASIS_BY_CATEGORY.basal.doseBasisLabel,
    importBoxHelperText: DOSE_BASIS_BY_CATEGORY.basal.importBoxHelperText,
    sampleFileName: 'basal-dose-sample.csv',
    sampleCsvContent: [
      'Name,Dose,Unit',
      'DAP 18:46:00,50,gm',
      'Micronutrient Mix,25,gm',
      'Neem Cake,250,gm',
    ].join('\r\n'),
  },
  {
    category: 'drip',
    boxTitle: 'Drip Products',
    previewHeading: 'Import Drip Products',
    doseBasisLabel: DOSE_BASIS_BY_CATEGORY.drip.doseBasisLabel,
    importBoxHelperText: DOSE_BASIS_BY_CATEGORY.drip.importBoxHelperText,
    sampleFileName: 'drip-sample.csv',
    sampleCsvContent: [
      'Name,Dose,Unit',
      '19:19:19 NPK,5,kg',
      'Humic Acid Liquid,2,ltr',
      'Calcium Nitrate,4,kg',
    ].join('\r\n'),
  },
] as const;

export const RECOGNIZED_NAME_HEADERS = [
  'name',
  'product name',
  'product',
  'item',
  'naam',
] as const;

export const RECOGNIZED_DOSE_HEADERS = [
  'dose',
  'quantity',
  'qty',
  'matra',
] as const;

export const RECOGNIZED_UNIT_HEADERS = ['unit', 'units'] as const;

const UNIT_ALIASES: Record<string, SupportedImportUnit> = {
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  millilitre: 'ml',
  millilitres: 'ml',
  'milli liter': 'ml',
  'milli litre': 'ml',
  l: 'ltr',
  lt: 'ltr',
  ltr: 'ltr',
  ltrs: 'ltr',
  liter: 'ltr',
  liters: 'ltr',
  litre: 'ltr',
  litres: 'ltr',
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  'kilo gram': 'kg',
  'kilo grams': 'kg',
  g: 'gm',
  gm: 'gm',
  gms: 'gm',
  gram: 'gm',
  grams: 'gm',
};

export function getProductImportBoxConfig(
  category: ProductImportCategory
): ProductImportBoxConfig {
  return (
    PRODUCT_IMPORT_BOXES.find((item) => item.category === category) ?? PRODUCT_IMPORT_BOXES[0]
  );
}

export function normalizeHeaderLabel(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function normalizeImportUnit(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return UNIT_ALIASES[cleaned] ?? raw.trim();
}

export function normalizeImportProductNameKey(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function sanitizeImportedProductName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/**
 * Converts CSV dose + unit into the exact `{ doseValue, formulation }` storage representation
 * used by manually added products:
 * - Liquid stores base `ml` (`ltr` multiplies by 1000)
 * - Powder stores base `gm` (`kg` multiplies by 1000)
 * - Invalid/empty doses safely default to `0` so one bad row never breaks the import
 * - Unsupported or empty units fall back to the manual Add Product form default (`Powder`, gm/kg)
 */
export function convertImportDoseAndUnit(
  rawDose: string,
  rawUnit: string
): {doseValue: number; formulation: FormulationType} {
  const trimmedDose = rawDose.trim().replace(/,/g, '');
  const parsed = trimmedDose ? Number(trimmedDose) : NaN;
  const numericDose = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;

  const normalizedUnit = normalizeImportUnit(rawUnit).toLowerCase();

  let formulation: FormulationType = 'Powder';
  let multiplier = 1;

  if (normalizedUnit === 'ml') {
    formulation = 'Liquid';
    multiplier = 1;
  } else if (normalizedUnit === 'ltr') {
    formulation = 'Liquid';
    multiplier = 1000;
  } else if (normalizedUnit === 'gm') {
    formulation = 'Powder';
    multiplier = 1;
  } else if (normalizedUnit === 'kg') {
    formulation = 'Powder';
    multiplier = 1000;
  } else {
    // Fallback matching manual product creation in ProductsTab (default formulation: Powder -> GM/KG)
    formulation = 'Powder';
    multiplier = 1;
  }

  const scaled = numericDose > 0 ? Math.round(numericDose * multiplier * 1_000_000) / 1_000_000 : 0;
  return {
    doseValue: scaled,
    formulation,
  };
}

export function filterCatalogRecordsForImportCategory(
  category: ProductImportCategory,
  allProducts: readonly ProductRecord[],
  allBasalDoses: readonly ProductRecord[]
): ProductRecord[] {
  if (category === 'basal') {
    return [...allBasalDoses];
  }
  const targetDbCategory: ProductCategory = category === 'spray' ? 'Spray' : 'Drip';
  return allProducts.filter((item) => item.category === targetDbCategory);
}

export function annotateImportPreviewRows(
  rows: readonly ImportedProductPreviewRow[],
  existingCategoryRecords: readonly ProductRecord[]
): AnnotatedImportPreviewRow[] {
  const existingByNameKey = new Map<string, ProductRecord>();
  for (const record of existingCategoryRecords) {
    const key = normalizeImportProductNameKey(record.name);
    if (key && !existingByNameKey.has(key)) {
      existingByNameKey.set(key, record);
    }
  }

  const seenInFile = new Set<string>();
  return rows.map((row) => {
    const key = normalizeImportProductNameKey(row.name);
    const existingRecord = key ? (existingByNameKey.get(key) ?? null) : null;

    if (key && seenInFile.has(key)) {
      return {
        ...row,
        isDuplicate: true,
        duplicateSource: 'in-file',
        existingRecord,
      };
    }

    if (key) {
      seenInFile.add(key);
    }

    if (existingRecord) {
      return {
        ...row,
        isDuplicate: true,
        duplicateSource: 'existing',
        existingRecord,
      };
    }

    return {
      ...row,
      isDuplicate: false,
      duplicateSource: null,
      existingRecord: null,
    };
  });
}

export function buildProductImportPlan(
  rows: readonly ImportedProductPreviewRow[],
  existingCategoryRecords: readonly ProductRecord[],
  targetCategory: ProductImportCategory,
  duplicateHandling: DuplicateImportHandling
): ProductImportPlan {
  const storeKind: 'products' | 'basal' = targetCategory === 'basal' ? 'basal' : 'products';
  const dbCategory: ProductCategory | undefined =
    targetCategory === 'spray' ? 'Spray' : targetCategory === 'drip' ? 'Drip' : undefined;

  const annotatedRows = annotateImportPreviewRows(rows, existingCategoryRecords);
  const recordsToAdd: ImportCatalogAddInput[] = [];
  const recordsToUpdate: ImportCatalogUpdateInput[] = [];
  let addedCount = 0;
  let skippedCount = 0;
  let updatedCount = 0;

  for (const row of annotatedRows) {
    const cleanName = sanitizeImportedProductName(row.name);
    if (!cleanName) {
      skippedCount += 1;
      continue;
    }

    // Subsequent duplicate rows inside the same CSV are always skipped (first occurrence kept)
    if (row.duplicateSource === 'in-file') {
      skippedCount += 1;
      continue;
    }

    const {doseValue, formulation} = convertImportDoseAndUnit(row.dose, row.unit);

    if (row.duplicateSource === 'existing' && row.existingRecord) {
      if (duplicateHandling === 'update') {
        recordsToUpdate.push({
          existing: row.existingRecord,
          doseValue,
          formulation,
        });
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      continue;
    }

    recordsToAdd.push({
      name: cleanName,
      doseValue,
      formulation,
      information: '',
      ...(dbCategory ? {category: dbCategory} : {}),
    });
    addedCount += 1;
  }

  return {
    storeKind,
    recordsToAdd,
    recordsToUpdate,
    addedCount,
    skippedCount,
    updatedCount,
  };
}

export function formatImportResultMessage(counts: {
  addedCount: number;
  skippedCount: number;
  updatedCount: number;
}): string {
  return `Import complete: ${counts.addedCount} added, ${counts.skippedCount} skipped, ${counts.updatedCount} updated`;
}

export function splitDoseAndUnit(
  rawDose: string,
  rawUnit = ''
): {dose: string; unit: string} {
  const trimmedDose = rawDose.trim();
  const normalizedExplicitUnit = normalizeImportUnit(rawUnit);

  if (!trimmedDose) {
    return {
      dose: '',
      unit: normalizedExplicitUnit,
    };
  }

  // Match leading number (including optional thousands commas like 1,000 or decimals like 2.5 / .5)
  // optionally followed by unit text like "500 ml", "500ml", "2 kg", "1.5 ltr"
  const match = /^([+-]?(?:\d+(?:,\d{3})*(?:\.\d+)?|\d*\.\d+))(?:\s*([a-zA-Z.\s]+))?$/.exec(
    trimmedDose
  );

  if (!match) {
    return {
      dose: trimmedDose,
      unit: normalizedExplicitUnit,
    };
  }

  const numericPart = match[1].replace(/,/g, '');
  const embeddedUnitRaw = match[2] ?? '';
  const normalizedEmbeddedUnit = normalizeImportUnit(embeddedUnitRaw);

  return {
    dose: numericPart,
    unit: normalizedExplicitUnit || normalizedEmbeddedUnit,
  };
}

/**
 * RFC-4180 compliant CSV parser supporting UTF-8 BOM, CRLF/LF/CR newlines,
 * commas inside double-quoted fields, escaped quotes (""), and Excel `sep=,` lines.
 */
export function parseSpreadsheetRowsFromCsv(csvText: string): string[][] {
  if (!csvText) return [];

  let content = csvText.replace(/^\uFEFF/, '');
  if (!content.trim()) return [];

  // Handle optional Excel delimiter directive on first line (e.g. "sep=,")
  let delimiter = ',';
  const sepMatch = /^sep=(.)(?:\r\n|\r|\n)/i.exec(content);
  if (sepMatch) {
    delimiter = sepMatch[1] || ',';
    content = content.slice(sepMatch[0].length);
  }

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i += 1) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        const next = content[i + 1];
        if (next === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"' && currentCell.length === 0) {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = '';
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && content[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentCell);
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += ch;
  }

  // Flush final cell/row if non-empty or if currentRow already has cells
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}

/**
 * Shared tabular parser for both CSV (Part 1) and Excel worksheets (later parts).
 */
export function parseProductRowsFromTable(
  table: readonly (readonly string[])[]
): ProductImportParseResult {
  const nonEmptyRows = table.filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''));
  if (nonEmptyRows.length === 0) {
    return {
      rows: [],
      hasValidStructure: false,
      recognizedColumns: {nameHeader: null, doseHeader: null, unitHeader: null},
    };
  }

  // Locate header row (first non-empty row containing a recognized Name column alias)
  let headerRowIndex = -1;
  let nameColIndex = -1;
  let doseColIndex = -1;
  let unitColIndex = -1;
  let nameHeader: string | null = null;
  let doseHeader: string | null = null;
  let unitHeader: string | null = null;

  const scanLimit = Math.min(nonEmptyRows.length, 5);
  for (let r = 0; r < scanLimit; r += 1) {
    const candidate = nonEmptyRows[r];
    let foundName = -1;
    let foundDose = -1;
    let foundUnit = -1;

    for (let c = 0; c < candidate.length; c += 1) {
      const normalized = normalizeHeaderLabel(String(candidate[c] ?? ''));
      if (!normalized) continue;

      if (
        foundName === -1 &&
        (RECOGNIZED_NAME_HEADERS as readonly string[]).includes(normalized)
      ) {
        foundName = c;
      } else if (
        foundDose === -1 &&
        (RECOGNIZED_DOSE_HEADERS as readonly string[]).includes(normalized)
      ) {
        foundDose = c;
      } else if (
        foundUnit === -1 &&
        (RECOGNIZED_UNIT_HEADERS as readonly string[]).includes(normalized)
      ) {
        foundUnit = c;
      }
    }

    if (foundName !== -1) {
      headerRowIndex = r;
      nameColIndex = foundName;
      doseColIndex = foundDose;
      unitColIndex = foundUnit;
      nameHeader = String(candidate[foundName]).trim();
      doseHeader = foundDose !== -1 ? String(candidate[foundDose]).trim() : null;
      unitHeader = foundUnit !== -1 ? String(candidate[foundUnit]).trim() : null;
      break;
    }
  }

  if (headerRowIndex === -1 || nameColIndex === -1) {
    return {
      rows: [],
      hasValidStructure: false,
      recognizedColumns: {nameHeader: null, doseHeader: null, unitHeader: null},
    };
  }

  const parsedRows: ImportedProductPreviewRow[] = [];
  for (let r = headerRowIndex + 1; r < nonEmptyRows.length; r += 1) {
    const row = nonEmptyRows[r];
    const name = String(row[nameColIndex] ?? '').trim();
    if (!name) {
      continue;
    }

    if (parsedRows.length >= MAX_IMPORT_PRODUCT_ROWS) {
      return {
        rows: [],
        hasValidStructure: true,
        exceededMaxRows: true,
        recognizedColumns: {
          nameHeader,
          doseHeader,
          unitHeader,
        },
      };
    }

    const rawDose = doseColIndex !== -1 ? String(row[doseColIndex] ?? '') : '';
    const rawUnit = unitColIndex !== -1 ? String(row[unitColIndex] ?? '') : '';
    const {dose, unit} = splitDoseAndUnit(rawDose, rawUnit);

    parsedRows.push({
      id: `import_row_${r}`,
      name,
      dose,
      unit,
    });
  }

  return {
    rows: parsedRows,
    hasValidStructure: true,
    exceededMaxRows: false,
    recognizedColumns: {
      nameHeader,
      doseHeader,
      unitHeader,
    },
  };
}

export function parseProductsFromCsv(csvText: string): ProductImportParseResult {
  const table = parseSpreadsheetRowsFromCsv(csvText);
  return parseProductRowsFromTable(table);
}

const EXCEL_MIME_TYPES = new Set([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/msexcel',
  'application/x-msexcel',
  'application/x-ms-excel',
  'application/x-excel',
  'application/xls',
  'application/xlsx',
]);

export function extractCleanImportFileName(
  rawName: string,
  fallback = 'imported-products'
): string {
  const trimmed = (rawName ?? '').trim();
  if (!trimmed) return fallback;

  let candidate = trimmed;
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // Keep original if malformed percent-encoding
  }

  // Strip query/fragment if content URI leaked parameters into name
  candidate = candidate.split('?')[0].split('#')[0];
  // Extract terminal path segment if content/provider path was included (e.g. primary:Download/file.csv)
  const lastSlash = Math.max(candidate.lastIndexOf('/'), candidate.lastIndexOf('\\'));
  if (lastSlash !== -1) {
    candidate = candidate.slice(lastSlash + 1);
  }
  const colonIdx = candidate.lastIndexOf(':');
  if (colonIdx !== -1 && colonIdx < candidate.length - 1) {
    const afterColon = candidate.slice(colonIdx + 1).trim();
    if (afterColon) {
      candidate = afterColon;
    }
  }

  return candidate.trim() || fallback;
}

export function isCsvFileName(fileName: string): boolean {
  const clean = extractCleanImportFileName(fileName, '').toLowerCase();
  return clean.endsWith('.csv');
}

export function isExcelFileName(fileName: string): boolean {
  const clean = extractCleanImportFileName(fileName, '').toLowerCase();
  return clean.endsWith('.xlsx') || clean.endsWith('.xls');
}

export function isExcelMimeType(mimeType: string): boolean {
  const normalized = (mimeType ?? '').split(';')[0].trim().toLowerCase();
  return normalized.length > 0 && EXCEL_MIME_TYPES.has(normalized);
}

/**
 * Inspects leading magic bytes for Excel workbooks:
 * - XLSX (ZIP container): 50 4B 03 04 ("PK\x03\x04") or empty ZIP 50 4B 05 06
 * - XLS (OLE2 Compound Binary): D0 CF 11 E0 A1 B1 1A E1
 */
export function isExcelMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 4) return false;
  // ZIP / XLSX
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  ) {
    return true;
  }
  // OLE2 / legacy XLS
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1
  ) {
    return true;
  }
  return false;
}

export function detectImportFileKind(
  fileName: string,
  mimeType: string,
  bytes?: Uint8Array
): 'excel' | 'csv' {
  if (bytes && isExcelMagicBytes(bytes)) {
    return 'excel';
  }
  if (isExcelFileName(fileName)) {
    return 'excel';
  }
  // Some Android/Windows environments report CSV files with application/vnd.ms-excel MIME;
  // trust explicit `.csv` extension over MIME when magic bytes are not binary Excel.
  if (isCsvFileName(fileName)) {
    return 'csv';
  }
  if (isExcelMimeType(mimeType)) {
    return 'excel';
  }
  return 'csv';
}

export async function readFileAsBytesWithFallback(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.byteLength > 0 || file.size === 0) {
        return bytes;
      }
    } catch {
      // Fall back to FileReader for Android WebView content:// URI streams
    }
  }

  if (typeof FileReader !== 'undefined') {
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error(FILE_READ_FAILED_MESSAGE));
        }
      };
      reader.onerror = () => reject(new Error(FILE_READ_FAILED_MESSAGE));
      reader.onabort = () => reject(new Error(FILE_READ_FAILED_MESSAGE));
      reader.readAsArrayBuffer(file);
    });
    return new Uint8Array(buffer);
  }

  throw new Error(FILE_READ_FAILED_MESSAGE);
}

export function decodeUtf8Bytes(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('utf-8');
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export function buildTimestampedSampleFileName(
  sampleFileName: string,
  now: Date = new Date()
): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    '_',
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  const dotIdx = sampleFileName.lastIndexOf('.');
  if (dotIdx > 0) {
    return `${sampleFileName.slice(0, dotIdx)}_${stamp}${sampleFileName.slice(dotIdx)}`;
  }
  return `${sampleFileName}_${stamp}`;
}

function formatWorksheetCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) {
    return '';
  }
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '';
  }
  if (typeof cell === 'string') {
    return cell;
  }
  if (typeof cell === 'boolean') {
    return cell ? 'TRUE' : 'FALSE';
  }
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    return cell.toISOString();
  }
  return String(cell);
}

export function extractFirstNonEmptySheetTableFromWorkbook(
  workbook: XLSXTypes.WorkBook,
  xlsxUtils: typeof XLSXTypes.utils
): string[][] {
  if (!workbook || !Array.isArray(workbook.SheetNames)) {
    return [];
  }

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets?.[sheetName];
    if (!sheet) continue;

    const rawRows = xlsxUtils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: true,
    });

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      continue;
    }

    const stringTable = rawRows.map((row) =>
      Array.isArray(row) ? row.map((cell) => formatWorksheetCellValue(cell)) : []
    );

    const hasAnyData = stringTable.some((row) => row.some((cell) => cell.trim() !== ''));
    if (hasAnyData) {
      return stringTable;
    }
  }

  return [];
}

/**
 * Lazily loads SheetJS only when an `.xlsx` or `.xls` workbook is actually parsed,
 * picks the first non-empty sheet, and sends its rows through the exact same
 * `parseProductRowsFromTable` pipeline used by CSV.
 * Returns an empty `ProductImportParseResult` on any corrupt/damaged or unrecognizable file.
 */
export async function parseProductsFromExcelBuffer(
  buffer: ArrayBuffer | Uint8Array
): Promise<ProductImportParseResult> {
  const emptyResult: ProductImportParseResult = {
    rows: [],
    hasValidStructure: false,
    recognizedColumns: {nameHeader: null, doseHeader: null, unitHeader: null},
  };

  try {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMPORT_FILE_SIZE_BYTES) {
      return emptyResult;
    }

    const XLSX = await import('xlsx');
    const workbook = XLSX.read(bytes, {
      type: 'array',
      cellDates: false,
      cellNF: false,
      cellText: false,
    });

    const table = extractFirstNonEmptySheetTableFromWorkbook(workbook, XLSX.utils);
    if (table.length === 0) {
      return emptyResult;
    }

    return parseProductRowsFromTable(table);
  } catch {
    return emptyResult;
  }
}
