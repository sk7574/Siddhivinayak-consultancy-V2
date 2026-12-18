import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import type {ProductRecord} from './productLogic.ts';
import {
  FILE_TOO_LARGE_MESSAGE,
  MAX_IMPORT_FILE_SIZE_BYTES,
  MAX_IMPORT_PRODUCT_ROWS,
  PRODUCT_IMPORT_BOXES,
  TOO_MANY_PRODUCTS_MESSAGE,
  annotateImportPreviewRows,
  buildProductImportPlan,
  buildTimestampedSampleFileName,
  convertImportDoseAndUnit,
  decodeUtf8Bytes,
  detectImportFileKind,
  extractCleanImportFileName,
  filterCatalogRecordsForImportCategory,
  formatImportResultMessage,
  getProductImportAcceptValue,
  isExcelFileName,
  isExcelMagicBytes,
  normalizeImportProductNameKey,
  normalizeImportUnit,
  parseProductsFromCsv,
  parseProductsFromExcelBuffer,
  parseSpreadsheetRowsFromCsv,
  readFileAsBytesWithFallback,
  splitDoseAndUnit,
} from './productImportLogic.ts';

function makeProduct(
  id: string,
  name: string,
  doseValue: number,
  formulation: 'Powder' | 'Liquid',
  category?: 'Spray' | 'Drip'
): ProductRecord {
  return {
    id,
    name,
    doseValue,
    formulation,
    information: 'Saved note',
    ...(category ? {category} : {}),
    createdAt: 1000,
    updatedAt: 1000,
  };
}

test('normalizeImportUnit normalizes all agricultural dose unit aliases cleanly', () => {
  assert.equal(normalizeImportUnit('ML'), 'ml');
  assert.equal(normalizeImportUnit('milliliter'), 'ml');
  assert.equal(normalizeImportUnit('Millilitres'), 'ml');
  assert.equal(normalizeImportUnit('L'), 'ltr');
  assert.equal(normalizeImportUnit('litre'), 'ltr');
  assert.equal(normalizeImportUnit('ltr'), 'ltr');
  assert.equal(normalizeImportUnit('liter'), 'ltr');
  assert.equal(normalizeImportUnit('kilo'), 'kg');
  assert.equal(normalizeImportUnit('KG'), 'kg');
  assert.equal(normalizeImportUnit('Kilogram'), 'kg');
  assert.equal(normalizeImportUnit('gram'), 'gm');
  assert.equal(normalizeImportUnit('gms'), 'gm');
  assert.equal(normalizeImportUnit('G'), 'gm');
  assert.equal(normalizeImportUnit('  '), '');
});

test('splitDoseAndUnit splits combined values like "500 ml" and "2 kg" while preserving empty dose', () => {
  assert.deepEqual(splitDoseAndUnit('500 ml', ''), {dose: '500', unit: 'ml'});
  assert.deepEqual(splitDoseAndUnit('2 kg', ''), {dose: '2', unit: 'kg'});
  assert.deepEqual(splitDoseAndUnit('1.5ltr', ''), {dose: '1.5', unit: 'ltr'});
  assert.deepEqual(splitDoseAndUnit('250 gms', ''), {dose: '250', unit: 'gm'});
  assert.deepEqual(splitDoseAndUnit('1,000 milliliter', ''), {dose: '1000', unit: 'ml'});
  assert.deepEqual(splitDoseAndUnit('', 'kilo'), {dose: '', unit: 'kg'});
  assert.deepEqual(splitDoseAndUnit('  ', ''), {dose: '', unit: ''});
});

test('all 3 sample CSV files parse cleanly back into valid preview rows', () => {
  for (const box of PRODUCT_IMPORT_BOXES) {
    const parsed = parseProductsFromCsv(box.sampleCsvContent);
    assert.equal(parsed.hasValidStructure, true, `Expected valid header for ${box.category}`);
    assert.equal(parsed.rows.length, 3, `Expected 3 sample rows for ${box.category}`);
    for (const row of parsed.rows) {
      assert.equal(row.name.length > 0, true);
      assert.equal(row.dose.length > 0, true);
      assert.equal(['ml', 'ltr', 'gm', 'kg'].includes(row.unit), true);
    }
  }
});

test('parseProductsFromCsv recognizes column aliases, quotes with commas, BOM, empty doses, and skips blank names', () => {
  const excelCsvWithBom =
    '\uFEFFSr No,Naam,Matra,Unit,Remarks\r\n' +
    '1,"Score, Fungicide",100,ML,Fungicide\r\n' +
    '2,"Saaf ""Double"" Powder",400 gms,,Powder\r\n' +
    '3,Urea Soluble,,kilo,Optional dose\r\n' +
    '   ,  ,  ,  ,  \r\n' +
    '4,,200,ml,Missing name should skip\r\n' +
    '5,Humic Acid,"1.5",Litre,Liquid\r\n';

  const result = parseProductsFromCsv(excelCsvWithBom);
  assert.equal(result.hasValidStructure, true);
  assert.deepEqual(result.recognizedColumns, {
    nameHeader: 'Naam',
    doseHeader: 'Matra',
    unitHeader: 'Unit',
  });
  assert.equal(result.rows.length, 4);

  assert.deepEqual(
    result.rows.map(({name, dose, unit}) => ({name, dose, unit})),
    [
      {name: 'Score, Fungicide', dose: '100', unit: 'ml'},
      {name: 'Saaf "Double" Powder', dose: '400', unit: 'gm'},
      {name: 'Urea Soluble', dose: '', unit: 'kg'},
      {name: 'Humic Acid', dose: '1.5', unit: 'ltr'},
    ]
  );
});

test('parseProductsFromCsv supports Product Name / Product / Item and Quantity / Qty headers in any order', () => {
  const csvA = 'Unit,Qty,Product Name\nmilliliter,250,Neem Oil\n';
  const resA = parseProductsFromCsv(csvA);
  assert.deepEqual(
    resA.rows.map(({name, dose, unit}) => ({name, dose, unit})),
    [{name: 'Neem Oil', dose: '250', unit: 'ml'}]
  );

  const csvB = 'Item,Quantity\nCalcium Nitrate,5 kilo\n';
  const resB = parseProductsFromCsv(csvB);
  assert.deepEqual(
    resB.rows.map(({name, dose, unit}) => ({name, dose, unit})),
    [{name: 'Calcium Nitrate', dose: '5', unit: 'kg'}]
  );

  const csvC = 'Product,Dose,Unit\nSulfur 80%,3,L\n';
  const resC = parseProductsFromCsv(csvC);
  assert.deepEqual(
    resC.rows.map(({name, dose, unit}) => ({name, dose, unit})),
    [{name: 'Sulfur 80%', dose: '3', unit: 'ltr'}]
  );
});

test('parseProductsFromCsv returns empty rows when file is empty, header-only, or unrecognized format', () => {
  assert.equal(parseProductsFromCsv('').rows.length, 0);
  assert.equal(parseProductsFromCsv('\uFEFF   \r\n  ').rows.length, 0);
  assert.equal(parseProductsFromCsv('Name,Dose,Unit\r\n').rows.length, 0);
  assert.equal(parseProductsFromCsv('Name,Dose,Unit\r\n,100,ml\r\n').rows.length, 0);
  assert.equal(parseProductsFromCsv('Email,Phone\r\na@b.com,123\r\n').rows.length, 0);
});

test('parseSpreadsheetRowsFromCsv skips Excel sep=, directive line cleanly', () => {
  const rows = parseSpreadsheetRowsFromCsv('sep=,\r\nName,Dose,Unit\r\nDAP,50,gram\r\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], ['Name', 'Dose', 'Unit']);
});

test('convertImportDoseAndUnit converts ml/ltr/gm/kg cleanly and handles invalid doses and unsupported units', () => {
  assert.deepEqual(convertImportDoseAndUnit('250', 'ml'), {doseValue: 250, formulation: 'Liquid'});
  assert.deepEqual(convertImportDoseAndUnit('1.5', 'ltr'), {doseValue: 1500, formulation: 'Liquid'});
  assert.deepEqual(convertImportDoseAndUnit('400', 'gm'), {doseValue: 400, formulation: 'Powder'});
  assert.deepEqual(convertImportDoseAndUnit('2.25', 'kg'), {doseValue: 2250, formulation: 'Powder'});

  // Invalid / empty / negative dose -> 0 rather than failing
  assert.deepEqual(convertImportDoseAndUnit('abc', 'ml'), {doseValue: 0, formulation: 'Liquid'});
  assert.deepEqual(convertImportDoseAndUnit('', 'gm'), {doseValue: 0, formulation: 'Powder'});
  assert.deepEqual(convertImportDoseAndUnit('-50', 'ml'), {doseValue: 0, formulation: 'Liquid'});

  // Unsupported or missing unit -> manual form default formulation ('Powder')
  assert.deepEqual(convertImportDoseAndUnit('50', 'bottle'), {doseValue: 50, formulation: 'Powder'});
  assert.deepEqual(convertImportDoseAndUnit('100', ''), {doseValue: 100, formulation: 'Powder'});
});

test('normalizeImportProductNameKey ignores case and extra outer/internal spaces', () => {
  assert.equal(
    normalizeImportProductNameKey('  Score   Fungicide  '),
    normalizeImportProductNameKey('score fungicide')
  );
  assert.equal(
    normalizeImportProductNameKey('DAP\t 18:46:00 '),
    normalizeImportProductNameKey('dap 18:46:00')
  );
});

test('filterCatalogRecordsForImportCategory keeps duplicates strictly scoped to target category', () => {
  const products = [
    makeProduct('p1', 'Score Fungicide', 100, 'Liquid', 'Spray'),
    makeProduct('p2', 'Calcium Nitrate', 4000, 'Powder', 'Drip'),
  ];
  const basal = [makeProduct('b1', 'Score Fungicide', 50, 'Powder')];

  assert.deepEqual(
    filterCatalogRecordsForImportCategory('spray', products, basal).map((x) => x.id),
    ['p1']
  );
  assert.deepEqual(
    filterCatalogRecordsForImportCategory('drip', products, basal).map((x) => x.id),
    ['p2']
  );
  assert.deepEqual(
    filterCatalogRecordsForImportCategory('basal', products, basal).map((x) => x.id),
    ['b1']
  );
});

test('annotateImportPreviewRows marks existing catalog duplicates and second+ in-file duplicates', () => {
  const existingSpray = [makeProduct('p1', 'Score Fungicide', 100, 'Liquid', 'Spray')];
  const rows = [
    {id: 'r1', name: '  score   fungicide ', dose: '200', unit: 'ml'},
    {id: 'r2', name: 'Amistar Top', dose: '150', unit: 'ml'},
    {id: 'r3', name: 'amistar   top', dose: '300', unit: 'ml'},
  ];

  const annotated = annotateImportPreviewRows(rows, existingSpray);
  assert.equal(annotated[0].isDuplicate, true);
  assert.equal(annotated[0].duplicateSource, 'existing');
  assert.equal(annotated[1].isDuplicate, false);
  assert.equal(annotated[1].duplicateSource, null);
  assert.equal(annotated[2].isDuplicate, true);
  assert.equal(annotated[2].duplicateSource, 'in-file');

  // If user removes r2 from preview, r3 becomes the first occurrence and is no longer a duplicate
  const afterRemove = annotateImportPreviewRows([rows[0], rows[2]], existingSpray);
  assert.equal(afterRemove[1].isDuplicate, false);
});

test('buildProductImportPlan handles skip and update modes with category tagging and in-file deduplication', () => {
  const existingSpray = [makeProduct('p1', 'Score Fungicide', 100, 'Liquid', 'Spray')];
  const rows = [
    {id: 'r1', name: 'Score Fungicide', dose: '2', unit: 'ltr'},
    {id: 'r2', name: 'Amistar Top', dose: '200', unit: 'ml'},
    {id: 'r3', name: 'AMISTAR   TOP', dose: '999', unit: 'ml'},
    {id: 'r4', name: 'Zero Dose Item', dose: 'invalid', unit: 'gm'},
  ];

  const skipPlan = buildProductImportPlan(rows, existingSpray, 'spray', 'skip');
  assert.equal(skipPlan.storeKind, 'products');
  assert.equal(skipPlan.addedCount, 2);
  assert.equal(skipPlan.skippedCount, 2);
  assert.equal(skipPlan.updatedCount, 0);
  assert.equal(skipPlan.recordsToAdd[0].category, 'Spray');
  assert.equal(skipPlan.recordsToAdd[1].doseValue, 0);
  assert.equal(
    formatImportResultMessage(skipPlan),
    'Import complete: 2 added, 2 skipped, 0 updated'
  );

  const updatePlan = buildProductImportPlan(rows, existingSpray, 'spray', 'update');
  assert.equal(updatePlan.addedCount, 2);
  assert.equal(updatePlan.skippedCount, 1); // in-file duplicate r3 stays skipped
  assert.equal(updatePlan.updatedCount, 1);
  assert.equal(updatePlan.recordsToUpdate[0].existing.id, 'p1');
  assert.equal(updatePlan.recordsToUpdate[0].doseValue, 2000);
  assert.equal(updatePlan.recordsToUpdate[0].formulation, 'Liquid');
  assert.equal(
    formatImportResultMessage(updatePlan),
    'Import complete: 2 added, 1 skipped, 1 updated'
  );

  const dripPlan = buildProductImportPlan(
    [{id: 'd1', name: 'Humic Acid', dose: '1.5', unit: 'ltr'}],
    [],
    'drip',
    'skip'
  );
  assert.equal(dripPlan.storeKind, 'products');
  assert.equal(dripPlan.recordsToAdd[0].category, 'Drip');
  assert.equal(dripPlan.recordsToAdd[0].doseValue, 1500);

  const basalPlan = buildProductImportPlan(
    [{id: 'b1', name: 'DAP 18:46:00', dose: '50', unit: 'gm'}],
    [],
    'basal',
    'skip'
  );
  assert.equal(basalPlan.storeKind, 'basal');
  assert.equal(basalPlan.recordsToAdd[0].category, undefined);
  assert.equal(basalPlan.recordsToAdd[0].doseValue, 50);
});

test('isExcelFileName recognizes .xlsx and .xls case-insensitively', () => {
  assert.equal(isExcelFileName('spray-list.xlsx'), true);
  assert.equal(isExcelFileName('DRIP_LIST.XLS'), true);
  assert.equal(isExcelFileName('  products.Xlsx  '), true);
  assert.equal(isExcelFileName('spray-sample.csv'), false);
  assert.equal(isExcelFileName('notes.txt'), false);
});

test('parseProductsFromExcelBuffer reads first non-empty sheet and shares CSV smart rules for .xlsx', async () => {
  const wb = XLSX.utils.book_new();
  const emptySheet = XLSX.utils.aoa_to_sheet([]);
  const dataSheet = XLSX.utils.aoa_to_sheet([
    ['', '', '', ''],
    ['', 'Product', 'Qty', 'Unit', ''],
    ['', 'Score Fungicide', 100, 'ML', ''],
    ['', 'Neem Oil', '500 ml', '', ''],
    ['', 'Humic Gold', 1.5, 'Litre', ''],
    ['', 'Plain Zinc', '', 'gm', ''],
    ['', '', 250, 'ml', ''],
    ['', '', '', '', ''],
  ]);
  const thirdSheet = XLSX.utils.aoa_to_sheet([
    ['Name', 'Dose', 'Unit'],
    ['Ignored Sheet Product', 50, 'gm'],
  ]);
  XLSX.utils.book_append_sheet(wb, emptySheet, 'EmptyFirst');
  XLSX.utils.book_append_sheet(wb, dataSheet, 'ActualData');
  XLSX.utils.book_append_sheet(wb, thirdSheet, 'Third');

  const xlsxBytes = XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'}) as Uint8Array;
  const parsed = await parseProductsFromExcelBuffer(xlsxBytes);

  assert.equal(parsed.hasValidStructure, true);
  assert.equal(parsed.rows.length, 4);
  assert.deepEqual(
    parsed.rows.map((r) => ({name: r.name, dose: r.dose, unit: r.unit})),
    [
      {name: 'Score Fungicide', dose: '100', unit: 'ml'},
      {name: 'Neem Oil', dose: '500', unit: 'ml'},
      {name: 'Humic Gold', dose: '1.5', unit: 'ltr'},
      {name: 'Plain Zinc', dose: '', unit: 'gm'},
    ]
  );
});

test('parseProductsFromExcelBuffer supports legacy .xls workbooks and feeds shared save plan cleanly', async () => {
  const wb = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Naam', 'Matra', 'Unit'],
    ['00:52:34 NPK', 2.5, 'kilo'],
    ['Boron Drip', '250 gram', ''],
  ]);
  XLSX.utils.book_append_sheet(wb, sheet, 'Drip');

  const xlsBytes = XLSX.write(wb, {type: 'buffer', bookType: 'xls'}) as Uint8Array;
  const parsed = await parseProductsFromExcelBuffer(xlsBytes);

  assert.equal(parsed.hasValidStructure, true);
  assert.equal(parsed.rows.length, 2);

  const plan = buildProductImportPlan(parsed.rows, [], 'drip', 'skip');
  assert.equal(plan.storeKind, 'products');
  assert.equal(plan.addedCount, 2);
  assert.equal(plan.recordsToAdd[0].category, 'Drip');
  assert.equal(plan.recordsToAdd[0].doseValue, 2500);
  assert.equal(plan.recordsToAdd[0].formulation, 'Powder');
  assert.equal(plan.recordsToAdd[1].doseValue, 250);
  assert.equal(plan.recordsToAdd[1].formulation, 'Powder');
});

test('parseProductsFromExcelBuffer handles empty, corrupt, or headerless workbooks without throwing', async () => {
  assert.deepEqual((await parseProductsFromExcelBuffer(new Uint8Array(0))).rows, []);
  assert.deepEqual(
    (await parseProductsFromExcelBuffer(new Uint8Array([0x50, 0x4b, 0xff, 0x00, 0xde, 0xad]))).rows,
    []
  );

  const badHeaderWb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    badHeaderWb,
    XLSX.utils.aoa_to_sheet([
      ['RandomCol1', 'RandomCol2'],
      ['Foo', 'Bar'],
    ]),
    'Sheet1'
  );
  const badBytes = XLSX.write(badHeaderWb, {type: 'buffer', bookType: 'xlsx'}) as Uint8Array;
  const badResult = await parseProductsFromExcelBuffer(badBytes);
  assert.equal(badResult.hasValidStructure, false);
  assert.deepEqual(badResult.rows, []);
});

test('import limits enforce 5 MB file cap and stop cleanly when product rows exceed 5000', async () => {
  assert.equal(MAX_IMPORT_FILE_SIZE_BYTES, 5 * 1024 * 1024);
  assert.equal(MAX_IMPORT_PRODUCT_ROWS, 5000);
  assert.equal(
    FILE_TOO_LARGE_MESSAGE,
    'File is too large. Please use a file smaller than 5 MB.'
  );
  assert.equal(TOO_MANY_PRODUCTS_MESSAGE, 'Too many products in this file (max 5000).');

  // Exactly 5000 CSV product rows -> allowed
  const rows5000 = ['Name,Dose,Unit'];
  for (let i = 1; i <= 5000; i += 1) {
    rows5000.push(`Product ${i},100,ml`);
  }
  const ok5000 = parseProductsFromCsv(rows5000.join('\n'));
  assert.equal(ok5000.exceededMaxRows, false);
  assert.equal(ok5000.rows.length, 5000);

  // 5001 CSV product rows -> stops cleanly with exceededMaxRows
  rows5000.push('Product 5001,100,ml');
  const overCsv = parseProductsFromCsv(rows5000.join('\n'));
  assert.equal(overCsv.exceededMaxRows, true);
  assert.deepEqual(overCsv.rows, []);

  // 5001 Excel product rows -> stops cleanly with exceededMaxRows
  const aoa: (string | number)[][] = [['Name', 'Dose', 'Unit']];
  for (let i = 1; i <= 5001; i += 1) {
    aoa.push([`Excel Product ${i}`, 50, 'gm']);
  }
  const overWb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(overWb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
  const overBytes = XLSX.write(overWb, {type: 'buffer', bookType: 'xlsx'}) as Uint8Array;
  const overExcel = await parseProductsFromExcelBuffer(overBytes);
  assert.equal(overExcel.exceededMaxRows, true);
  assert.deepEqual(overExcel.rows, []);
});

test('getProductImportAcceptValue includes CSV/XLS/XLSX MIME types for browser and Android APK', () => {
  const browserAccept = getProductImportAcceptValue(false);
  for (const token of [
    '.csv',
    '.xlsx',
    '.xls',
    'text/csv',
    'text/comma-separated-values',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ]) {
    assert.equal(browserAccept.includes(token), true, `Browser accept missing ${token}`);
  }

  const androidAccept = getProductImportAcceptValue(true);
  assert.equal(androidAccept.includes('text/plain'), true);
  assert.equal(androidAccept.includes('application/octet-stream'), true);
  assert.equal(androidAccept.includes('text/comma-separated-values'), true);
});

test('extractCleanImportFileName and detectImportFileKind handle Android content:// URI names, MIME quirks, and Excel magic bytes', async () => {
  assert.equal(
    extractCleanImportFileName('primary:Download/my%20spray%20list.xlsx?download=1'),
    'my spray list.xlsx'
  );
  assert.equal(extractCleanImportFileName('msf:100042'), '100042');
  assert.equal(extractCleanImportFileName('   ', 'fallback.csv'), 'fallback.csv');

  // Build real XLSX and XLS byte arrays to test magic-byte detection even when filename & MIME are stripped
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Name', 'Dose', 'Unit'],
      ['Score', '100', 'ml'],
    ]),
    'Sheet1'
  );
  const xlsxBytes = new Uint8Array(XLSX.write(wb, {type: 'buffer', bookType: 'xlsx'}));
  const xlsBytes = new Uint8Array(XLSX.write(wb, {type: 'buffer', bookType: 'xls'}));
  const csvBytes = new TextEncoder().encode('Name,Dose,Unit\nScore,100,ml\n');

  assert.equal(isExcelMagicBytes(xlsxBytes), true);
  assert.equal(isExcelMagicBytes(xlsBytes), true);
  assert.equal(isExcelMagicBytes(csvBytes), false);

  // Extensionless Android content URI file ("100042") with empty MIME -> detected via magic bytes!
  assert.equal(detectImportFileKind('100042', '', xlsxBytes), 'excel');
  assert.equal(detectImportFileKind('100042', '', xlsBytes), 'excel');
  assert.equal(detectImportFileKind('100042', '', csvBytes), 'csv');

  // `.csv` tagged by Windows/Android as application/vnd.ms-excel must stay CSV when bytes are text!
  assert.equal(
    detectImportFileKind('spray-sample.csv', 'application/vnd.ms-excel', csvBytes),
    'csv'
  );
  // Extensionless with Excel MIME
  assert.equal(
    detectImportFileKind(
      'document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ),
    'excel'
  );
});

test('readFileAsBytesWithFallback decodes bytes cleanly and handles arrayBuffer error fallback', async () => {
  const sampleBytes = new TextEncoder().encode('Name,Dose,Unit\nNeem Oil,500,ml\n');
  const fakeFile = {
    name: 'products.csv',
    size: sampleBytes.byteLength,
    arrayBuffer: async () => sampleBytes.buffer,
  } as unknown as File;

  const read = await readFileAsBytesWithFallback(fakeFile);
  assert.equal(decodeUtf8Bytes(read), 'Name,Dose,Unit\nNeem Oil,500,ml\n');

  const failingFile = {
    name: 'broken.csv',
    size: 12,
    arrayBuffer: async () => {
      throw new Error('NotReadableError');
    },
  } as unknown as File;
  await assert.rejects(
    () => readFileAsBytesWithFallback(failingFile),
    /Could not read the selected file/
  );
});

test('buildTimestampedSampleFileName generates collision-free filenames preserving .csv extension', () => {
  const dt = new Date(2026, 11, 18, 9, 5, 7);
  assert.equal(
    buildTimestampedSampleFileName('spray-sample.csv', dt),
    'spray-sample_20261218_090507.csv'
  );
});

