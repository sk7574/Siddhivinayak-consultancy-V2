import type * as XLSXTypes from 'xlsx';
import {
  MAX_IMPORT_FILE_SIZE_BYTES,
  extractFirstNonEmptySheetTableFromWorkbook,
  normalizeHeaderLabel,
  parseSpreadsheetRowsFromCsv,
} from './productImportLogic';

export interface ContactRecord {
  id: string;
  name: string;
  mobile: string;
  createdAt: number;
  updatedAt: number;
}

export interface ContactImportRawRow {
  id: string;
  rowNumber: number;
  rawName: string;
  rawMobile: string;
}

export type ContactImportRowStatus = 'valid' | 'duplicate' | 'invalid';

export interface EvaluatedContactImportRow {
  id: string;
  rowNumber: number;
  name: string;
  mobile: string;
  rawMobile: string;
  status: ContactImportRowStatus;
  reason: string;
}

export interface ContactImportEvaluation {
  rows: EvaluatedContactImportRow[];
  totalCount: number;
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  recordsToSave: Array<{name: string; mobile: string}>;
}

export interface ContactImportParseResult {
  rows: ContactImportRawRow[];
  hasValidStructure: boolean;
  exceededMaxRows?: boolean;
  recognizedColumns: {
    nameHeader: string | null;
    mobileHeader: string | null;
  };
}

export const MAX_IMPORT_CONTACT_ROWS = 5000;

export const TOO_MANY_CONTACTS_MESSAGE =
  'Too many contacts in this file (max 5000).';

export const NO_CONTACTS_FOUND_MESSAGE =
  'No contacts found in this file. Please ensure it has Farmer Name and Mobile Number columns or download the Sample CSV.';

export const INVALID_CONTACT_COLUMNS_MESSAGE =
  'Could not find Farmer Name and Mobile Number columns. Please use headers like "Farmer Name" and "Mobile Number" or download the Sample CSV.';

export const CONTACT_SAMPLE_FILE_NAME = 'farmer-contacts-sample.csv';

export const CONTACT_SAMPLE_CSV_CONTENT = [
  'Farmer Name,Mobile Number',
  'Ramesh Patil,9876543210',
  'Suresh Deshmukh,+91 98230 12345',
  'Mahesh Jadhav,09765432100',
].join('\r\n');

export const RECOGNIZED_CONTACT_NAME_HEADERS = [
  'name',
  'farmer name',
  'farmer',
  'customer name',
  'contact name',
  'naam',
] as const;

export const RECOGNIZED_CONTACT_MOBILE_HEADERS = [
  'mobile',
  'number',
  'phone',
  'mobile number',
  'phone number',
  'contact',
  'contact number',
  'mobile no',
  'phone no',
  'mob',
  'whatsapp',
  'whatsapp number',
] as const;

export function sanitizeContactName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ');
}

export function normalizeContactNameSearchKey(name: string): string {
  return sanitizeContactName(name).toLowerCase();
}

export function cleanAndValidateIndianMobile(
  rawMobile: string
): {ok: true; mobile: string} | {ok: false; error: string} {
  const trimmed = String(rawMobile ?? '').trim();
  if (!trimmed) {
    return {ok: false, error: 'Mobile number is required.'};
  }

  // Remove spaces, hyphens, dots, and parentheses commonly typed in phone numbers
  const strippedPunctuation = trimmed.replace(/[\s\-().]+/g, '');
  if (!strippedPunctuation) {
    return {ok: false, error: 'Mobile number is required.'};
  }

  // Reject unexpected characters outside optional leading + and digits
  if (!/^\+?\d+$/.test(strippedPunctuation)) {
    return {ok: false, error: 'Enter a valid 10-digit Indian mobile number.'};
  }

  let digits = strippedPunctuation;
  if (digits.startsWith('+')) {
    if (!digits.startsWith('+91')) {
      return {ok: false, error: 'Enter a valid 10-digit Indian mobile number.'};
    }
    digits = digits.slice(3);
  } else if (digits.startsWith('0091') && digits.length >= 14) {
    digits = digits.slice(4);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  }

  // Strip leading 0 prefix (e.g., 09876543210 or +91 09876543210)
  while (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {ok: false, error: 'Enter a valid 10-digit Indian mobile number.'};
  }

  return {ok: true, mobile: digits};
}

export function validateContactFormInput(
  input: {name: string; mobile: string},
  existingContacts: readonly ContactRecord[],
  excludeContactId?: string
): {ok: true; name: string; mobile: string} | {ok: false; error: string} {
  const cleanName = sanitizeContactName(input.name);
  if (!cleanName) {
    return {ok: false, error: 'Please enter the farmer name.'};
  }

  const mobileRes = cleanAndValidateIndianMobile(input.mobile);
  if (!mobileRes.ok) {
    return {ok: false, error: mobileRes.error};
  }

  const duplicate = existingContacts.find(
    (contact) =>
      contact.mobile === mobileRes.mobile &&
      (!excludeContactId || contact.id !== excludeContactId)
  );
  if (duplicate) {
    return {
      ok: false,
      error: `This mobile number is already saved for "${duplicate.name}".`,
    };
  }

  return {
    ok: true,
    name: cleanName,
    mobile: mobileRes.mobile,
  };
}

export function filterContactsByQuery(
  contacts: readonly ContactRecord[],
  query: string
): ContactRecord[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...contacts];
  }

  const textQuery = sanitizeContactName(trimmed).toLowerCase();
  const digitQuery = trimmed.replace(/\D+/g, '');
  const trimmedPrefixDigitQuery = trimmed.trim().startsWith('+91')
    ? digitQuery.slice(2).replace(/^0+/, '')
    : digitQuery.replace(/^0+/, '');

  return contacts.filter((contact) => {
    const nameMatch = normalizeContactNameSearchKey(contact.name).includes(textQuery);
    if (nameMatch) return true;
    if (contact.mobile.includes(trimmed)) return true;
    if (digitQuery.length > 0 && contact.mobile.includes(digitQuery)) return true;
    if (
      trimmedPrefixDigitQuery.length > 0 &&
      contact.mobile.includes(trimmedPrefixDigitQuery)
    ) {
      return true;
    }
    return false;
  });
}

export function parseContactRowsFromTable(
  table: readonly (readonly string[])[]
): ContactImportParseResult {
  const nonEmptyRows = table.filter((row) =>
    row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmptyRows.length === 0) {
    return {
      rows: [],
      hasValidStructure: false,
      recognizedColumns: {nameHeader: null, mobileHeader: null},
    };
  }

  let headerRowIndex = -1;
  let nameColIndex = -1;
  let mobileColIndex = -1;
  let nameHeader: string | null = null;
  let mobileHeader: string | null = null;

  const scanLimit = Math.min(nonEmptyRows.length, 5);
  for (let r = 0; r < scanLimit; r += 1) {
    const candidate = nonEmptyRows[r];
    let foundName = -1;
    let foundMobile = -1;

    for (let c = 0; c < candidate.length; c += 1) {
      const normalized = normalizeHeaderLabel(String(candidate[c] ?? ''));
      if (!normalized) continue;

      if (
        foundName === -1 &&
        (RECOGNIZED_CONTACT_NAME_HEADERS as readonly string[]).includes(normalized)
      ) {
        foundName = c;
      } else if (
        foundMobile === -1 &&
        (RECOGNIZED_CONTACT_MOBILE_HEADERS as readonly string[]).includes(normalized)
      ) {
        foundMobile = c;
      }
    }

    if (foundName !== -1 && foundMobile !== -1) {
      headerRowIndex = r;
      nameColIndex = foundName;
      mobileColIndex = foundMobile;
      nameHeader = String(candidate[foundName]).trim();
      mobileHeader = String(candidate[foundMobile]).trim();
      break;
    }
  }

  if (headerRowIndex === -1 || nameColIndex === -1 || mobileColIndex === -1) {
    return {
      rows: [],
      hasValidStructure: false,
      recognizedColumns: {nameHeader: null, mobileHeader: null},
    };
  }

  const parsedRows: ContactImportRawRow[] = [];
  for (let r = headerRowIndex + 1; r < nonEmptyRows.length; r += 1) {
    const row = nonEmptyRows[r];
    const rawName = String(row[nameColIndex] ?? '').trim();
    const rawMobile = String(row[mobileColIndex] ?? '').trim();

    if (!rawName && !rawMobile) {
      continue;
    }

    if (parsedRows.length >= MAX_IMPORT_CONTACT_ROWS) {
      return {
        rows: [],
        hasValidStructure: true,
        exceededMaxRows: true,
        recognizedColumns: {nameHeader, mobileHeader},
      };
    }

    parsedRows.push({
      id: `contact_import_row_${r}`,
      rowNumber: r - headerRowIndex,
      rawName,
      rawMobile,
    });
  }

  return {
    rows: parsedRows,
    hasValidStructure: true,
    exceededMaxRows: false,
    recognizedColumns: {nameHeader, mobileHeader},
  };
}

export function parseContactsFromCsv(csvText: string): ContactImportParseResult {
  const table = parseSpreadsheetRowsFromCsv(csvText);
  return parseContactRowsFromTable(table);
}

export async function parseContactsFromExcelBuffer(
  buffer: ArrayBuffer | Uint8Array
): Promise<ContactImportParseResult> {
  const emptyResult: ContactImportParseResult = {
    rows: [],
    hasValidStructure: false,
    recognizedColumns: {nameHeader: null, mobileHeader: null},
  };

  try {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMPORT_FILE_SIZE_BYTES) {
      return emptyResult;
    }

    const XLSX: typeof XLSXTypes = await import('xlsx');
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

    return parseContactRowsFromTable(table);
  } catch {
    return emptyResult;
  }
}

export function evaluateContactImportRows(
  rawRows: readonly ContactImportRawRow[],
  existingContacts: readonly ContactRecord[]
): ContactImportEvaluation {
  const existingByMobile = new Map<string, ContactRecord>();
  for (const contact of existingContacts) {
    if (contact.mobile && !existingByMobile.has(contact.mobile)) {
      existingByMobile.set(contact.mobile, contact);
    }
  }

  const seenInFile = new Set<string>();
  const evaluatedRows: EvaluatedContactImportRow[] = [];
  const recordsToSave: Array<{name: string; mobile: string}> = [];

  let validCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const row of rawRows) {
    const cleanName = sanitizeContactName(row.rawName);
    const mobileResult = cleanAndValidateIndianMobile(row.rawMobile);

    if (!cleanName && !mobileResult.ok) {
      invalidCount += 1;
      evaluatedRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        name: '',
        mobile: '',
        rawMobile: row.rawMobile,
        status: 'invalid',
        reason: 'Missing farmer name and invalid mobile number',
      });
      continue;
    }

    if (!cleanName) {
      invalidCount += 1;
      evaluatedRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        name: '',
        mobile: mobileResult.ok ? mobileResult.mobile : '',
        rawMobile: row.rawMobile,
        status: 'invalid',
        reason: 'Farmer name is required',
      });
      continue;
    }

    if (!mobileResult.ok) {
      invalidCount += 1;
      evaluatedRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        name: cleanName,
        mobile: '',
        rawMobile: row.rawMobile,
        status: 'invalid',
        reason: mobileResult.error.replace(/\.$/, ''),
      });
      continue;
    }

    const cleanedMobile = mobileResult.mobile;

    if (seenInFile.has(cleanedMobile)) {
      duplicateCount += 1;
      evaluatedRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        name: cleanName,
        mobile: cleanedMobile,
        rawMobile: row.rawMobile,
        status: 'duplicate',
        reason: 'Duplicate number in file',
      });
      continue;
    }

    seenInFile.add(cleanedMobile);

    const existingMatch = existingByMobile.get(cleanedMobile);
    if (existingMatch) {
      duplicateCount += 1;
      evaluatedRows.push({
        id: row.id,
        rowNumber: row.rowNumber,
        name: cleanName,
        mobile: cleanedMobile,
        rawMobile: row.rawMobile,
        status: 'duplicate',
        reason: `Already saved (${existingMatch.name})`,
      });
      continue;
    }

    validCount += 1;
    recordsToSave.push({
      name: cleanName,
      mobile: cleanedMobile,
    });
    evaluatedRows.push({
      id: row.id,
      rowNumber: row.rowNumber,
      name: cleanName,
      mobile: cleanedMobile,
      rawMobile: row.rawMobile,
      status: 'valid',
      reason: 'Ready to import',
    });
  }

  return {
    rows: evaluatedRows,
    totalCount: evaluatedRows.length,
    validCount,
    duplicateCount,
    invalidCount,
    recordsToSave,
  };
}

export function formatContactImportSuccessMessage(counts: {
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
}): string {
  const savedLabel = counts.validCount === 1 ? '1 contact saved' : `${counts.validCount} contacts saved`;
  const skippedParts: string[] = [];
  if (counts.duplicateCount > 0) {
    skippedParts.push(
      `${counts.duplicateCount} duplicate${counts.duplicateCount === 1 ? '' : 's'} skipped`
    );
  }
  if (counts.invalidCount > 0) {
    skippedParts.push(
      `${counts.invalidCount} invalid ${counts.invalidCount === 1 ? 'row' : 'rows'} skipped`
    );
  }
  if (skippedParts.length === 0) {
    return `${savedLabel} successfully.`;
  }
  return `${savedLabel} (${skippedParts.join(', ')}).`;
}
