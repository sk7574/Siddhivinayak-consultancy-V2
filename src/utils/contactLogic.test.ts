import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {
  CONTACT_SAMPLE_CSV_CONTENT,
  cleanAndValidateIndianMobile,
  evaluateContactImportRows,
  filterContactsByQuery,
  formatContactImportSuccessMessage,
  parseContactsFromCsv,
  parseContactsFromExcelBuffer,
  validateContactFormInput,
  type ContactRecord,
} from './contactLogic.ts';

function makeContact(overrides: Partial<ContactRecord> & {id: string; name: string; mobile: string}): ContactRecord {
  return {
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides,
  };
}

test('cleanAndValidateIndianMobile cleans spaces, +91, 91, and 0 prefixes and rejects invalid numbers', () => {
  assert.deepEqual(cleanAndValidateIndianMobile('9876543210'), {ok: true, mobile: '9876543210'});
  assert.deepEqual(cleanAndValidateIndianMobile(' +91 98230 12345 '), {ok: true, mobile: '9823012345'});
  assert.deepEqual(cleanAndValidateIndianMobile('+91-97654-32100'), {ok: true, mobile: '9765432100'});
  assert.deepEqual(cleanAndValidateIndianMobile('09876543210'), {ok: true, mobile: '9876543210'});
  assert.deepEqual(cleanAndValidateIndianMobile('919876543210'), {ok: true, mobile: '9876543210'});
  assert.deepEqual(cleanAndValidateIndianMobile('0091 78901 23456'), {ok: true, mobile: '7890123456'});
  assert.deepEqual(cleanAndValidateIndianMobile('+91 06789 012340'), {ok: true, mobile: '6789012340'});
  assert.deepEqual(cleanAndValidateIndianMobile('(0) 88888-77777'), {ok: true, mobile: '8888877777'});

  assert.equal(cleanAndValidateIndianMobile('').ok, false);
  assert.equal(cleanAndValidateIndianMobile('987654321').ok, false);
  assert.equal(cleanAndValidateIndianMobile('98765432101').ok, false);
  assert.equal(cleanAndValidateIndianMobile('5876543210').ok, false);
  assert.equal(cleanAndValidateIndianMobile('1234567890').ok, false);
  assert.equal(cleanAndValidateIndianMobile('+44 9876543210').ok, false);
  assert.equal(cleanAndValidateIndianMobile('98765abcde').ok, false);
});

test('validateContactFormInput validates farmer name, cleaned mobile, and duplicate prevention cleanly', () => {
  const existing: ContactRecord[] = [
    makeContact({id: 'c1', name: 'Ramesh Patil', mobile: '9876543210'}),
    makeContact({id: 'c2', name: 'Suresh Jadhav', mobile: '9823012345'}),
  ];

  assert.deepEqual(
    validateContactFormInput({name: '  ', mobile: '9876543210'}, existing),
    {ok: false, error: 'Please enter the farmer name.'}
  );

  assert.deepEqual(
    validateContactFormInput({name: 'Amit Pawar', mobile: '12345'}, existing),
    {ok: false, error: 'Enter a valid 10-digit Indian mobile number.'}
  );

  // Duplicate check blocks same cleaned mobile against another contact
  const dup = validateContactFormInput({name: 'New Person', mobile: '+91 98765 43210'}, existing);
  assert.equal(dup.ok, false);

  // Edit allows keeping same contact's own mobile number
  assert.deepEqual(
    validateContactFormInput({name: '  Ramesh   K. Patil ', mobile: '09876543210'}, existing, 'c1'),
    {ok: true, name: 'Ramesh K. Patil', mobile: '9876543210'}
  );

  // Edit blocks changing into another contact's mobile number
  const conflictEdit = validateContactFormInput(
    {name: 'Ramesh Patil', mobile: '9823012345'},
    existing,
    'c1'
  );
  assert.equal(conflictEdit.ok, false);
});

test('filterContactsByQuery matches Marathi/English names and partial mobile digits', () => {
  const contacts: ContactRecord[] = [
    makeContact({id: 'c1', name: 'Ramesh Patil', mobile: '9876543210'}),
    makeContact({id: 'c2', name: 'रमेश जाधव', mobile: '9823012345'}),
    makeContact({id: 'c3', name: 'Sunil Shinde', mobile: '7776665554'}),
  ];

  assert.equal(filterContactsByQuery(contacts, '').length, 3);
  assert.deepEqual(
    filterContactsByQuery(contacts, 'patil').map((c) => c.id),
    ['c1']
  );
  assert.deepEqual(
    filterContactsByQuery(contacts, 'रमेश').map((c) => c.id),
    ['c2']
  );
  assert.deepEqual(
    filterContactsByQuery(contacts, '2301').map((c) => c.id),
    ['c2']
  );
  assert.deepEqual(
    filterContactsByQuery(contacts, '+91 77766').map((c) => c.id),
    ['c3']
  );
});

test('parseContactsFromCsv supports common header names, sample CSV, and reversed column order', () => {
  const sampleParsed = parseContactsFromCsv(CONTACT_SAMPLE_CSV_CONTENT);
  assert.equal(sampleParsed.hasValidStructure, true);
  assert.equal(sampleParsed.rows.length, 3);

  const hindiHeadersCsv = [
    'Phone,Naam',
    '+91 99887 76655,Ganesh Kulkarni',
    '09112233445,Prakash More',
  ].join('\n');
  const parsedHindi = parseContactsFromCsv(hindiHeadersCsv);
  assert.equal(parsedHindi.hasValidStructure, true);
  assert.equal(parsedHindi.recognizedColumns.nameHeader, 'Naam');
  assert.equal(parsedHindi.recognizedColumns.mobileHeader, 'Phone');
  assert.equal(parsedHindi.rows[0].rawName, 'Ganesh Kulkarni');
  assert.equal(parsedHindi.rows[0].rawMobile, '+91 99887 76655');

  const alternateHeadersCsv = [
    'Name,Number',
    ',9876543210',
    'Kiran Joshi,98765',
  ].join('\n');
  const parsedAlt = parseContactsFromCsv(alternateHeadersCsv);
  assert.equal(parsedAlt.hasValidStructure, true);
  // Row with missing name must still be captured so preview marks it invalid
  assert.equal(parsedAlt.rows.length, 2);
  assert.equal(parsedAlt.rows[0].rawName, '');
});

test('parseContactsFromExcelBuffer parses .xlsx sheet with numeric mobile cells cleanly', async () => {
  const ws = XLSX.utils.aoa_to_sheet([
    ['Farmer Name', 'Mobile Number'],
    ['Anil Deshpande', 9822011223],
    ['Vijay Kale', '+91 97665 44332'],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Farmers');
  const buffer = XLSX.write(wb, {type: 'array', bookType: 'xlsx'}) as ArrayBuffer;

  const parsed = await parseContactsFromExcelBuffer(buffer);
  assert.equal(parsed.hasValidStructure, true);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].rawName, 'Anil Deshpande');
  assert.equal(parsed.rows[0].rawMobile, '9822011223');
});

test('evaluateContactImportRows classifies valid, duplicate (existing + in-file), and invalid rows accurately', () => {
  const existing: ContactRecord[] = [
    makeContact({id: 'c1', name: 'Existing Farmer', mobile: '9876543210'}),
  ];

  const csv = [
    'Farmer Name,Mobile Number',
    'Ramesh Patil,+91 98230 12345', // valid #1
    'Mahesh Jadhav,09765432100', // valid #2
    'Duplicate Existing,9876543210', // duplicate against existing
    'Duplicate In File,09823012345', // duplicate against row 1 after cleaning leading 0
    ',9988776655', // invalid: empty name
    'Short Number,98765', // invalid: bad mobile
    'Bad Prefix,1234567890', // invalid: leading 1
  ].join('\n');

  const parsed = parseContactsFromCsv(csv);
  const evaluation = evaluateContactImportRows(parsed.rows, existing);

  assert.equal(evaluation.totalCount, 7);
  assert.equal(evaluation.validCount, 2);
  assert.equal(evaluation.duplicateCount, 2);
  assert.equal(evaluation.invalidCount, 3);
  assert.deepEqual(evaluation.recordsToSave, [
    {name: 'Ramesh Patil', mobile: '9823012345'},
    {name: 'Mahesh Jadhav', mobile: '9765432100'},
  ]);
  assert.equal(evaluation.rows[2].status, 'duplicate');
  assert.equal(evaluation.rows[3].status, 'duplicate');
  assert.equal(evaluation.rows[4].status, 'invalid');
  assert.equal(evaluation.rows[5].status, 'invalid');
  assert.equal(evaluation.rows[6].status, 'invalid');

  assert.equal(
    formatContactImportSuccessMessage(evaluation),
    '2 contacts saved (2 duplicates skipped, 3 invalid rows skipped).'
  );
});
