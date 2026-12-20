import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_REMINDER_MS,
  BACKUP_REMINDER_SNOOZE_MS,
  BACKUP_SCHEMA_ID,
  FIXED_BACKUP_FILENAME,
  buildBackupFilename,
  evaluateHomeBackupReminder,
  getDaysSinceTimestamp,
  parseAndValidateBackupJson,
  serializeBackupPayload,
  shouldShowBackupReminder,
  validateSerializedBackupCompleteness,
  type AppBackupPayload,
} from './backupLogic.ts';

test('serializeBackupPayload and parseAndValidateBackupJson round-trip all data cleanly', () => {
  const sample: AppBackupPayload = {
    schema: BACKUP_SCHEMA_ID,
    version: 1,
    exportedAt: 1700000000000,
    lastBackupAt: 1700000000000,
    authAccount: {
      username: 'siddhi',
      passwordHash: 'hash123',
      createdAt: 1699000000000,
    },
    products: [
      {
        id: 'prod_1',
        name: 'Copper Oxychloride 50% WP',
        doseValue: 500,
        formulation: 'Powder',
        information: 'Fungicide',
        createdAt: 1699100000000,
        updatedAt: 1699100000000,
      },
    ],
    basalDoses: [
      {
        id: 'basal_1',
        name: 'Neem Cake',
        doseValue: 2000,
        formulation: 'Powder',
        information: 'Basal',
        createdAt: 1699200000000,
        updatedAt: 1699200000000,
      },
    ],
    template: {
      id: 'active_a4_template',
      fileName: 'letterhead.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,AA==',
      width: 840,
      height: 1188,
      headerTopPercent: 22,
      updatedAt: 1699300000000,
    },
    history: [
      {
        id: 'hist_1',
        farmerName: 'Ramesh Patil',
        sharedAt: 1699400000000,
        actionType: 'shared',
        fileName: 'schedule.png',
        imageDataUrl: 'data:image/png;base64,BB==',
        thumbnailDataUrl: 'data:image/jpeg;base64,CC==',
        imageWidth: 2480,
        imageHeight: 3508,
        dateCount: 2,
      },
    ],
  };

  const json = serializeBackupPayload(sample);
  const parsed = parseAndValidateBackupJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.deepEqual(parsed.payload, sample);
  }
});

test('parseAndValidateBackupJson rejects invalid JSON and wrong schema', () => {
  const badJson = parseAndValidateBackupJson('{not json');
  assert.equal(badJson.ok, false);

  const wrongSchema = parseAndValidateBackupJson(JSON.stringify({schema: 'other', version: 1}));
  assert.equal(wrongSchema.ok, false);
});

test('shouldShowBackupReminder triggers at >= 7 days and resets after backup', () => {
  const now = 1700000000000;
  const sixDaysAgo = now - (BACKUP_REMINDER_MS - 60_000);
  const sevenDaysAgo = now - BACKUP_REMINDER_MS;

  assert.equal(shouldShowBackupReminder(sixDaysAgo, null, now), false);
  assert.equal(shouldShowBackupReminder(sevenDaysAgo, null, now), true);

  // Never backed up yet, account created 7 days ago -> triggers
  assert.equal(shouldShowBackupReminder(null, sevenDaysAgo, now), true);
  // Never backed up yet, account created today -> does not trigger
  assert.equal(shouldShowBackupReminder(null, now, now), false);

  // After export resets lastBackupAt to now -> no longer reminds
  assert.equal(shouldShowBackupReminder(now, sevenDaysAgo, now), false);
  assert.equal(getDaysSinceTimestamp(sevenDaysAgo, now), 7);
});

test('evaluateHomeBackupReminder covers empty app, never backed up, 8 days, 2 days, export reset, and 1-day snooze', () => {
  const now = 1700000000000;
  const dayMs = 24 * 60 * 60 * 1000;

  // Case 7: Fresh app with no data -> no banner
  const freshApp = evaluateHomeBackupReminder({
    hasData: false,
    lastBackupAt: null,
    snoozedUntil: null,
    nowMs: now,
  });
  assert.equal(freshApp.shouldShow, false);

  // Case 1: Never backed up + data exists -> shows expected English copy
  const neverBackedUpWithData = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: null,
    snoozedUntil: null,
    nowMs: now,
  });
  assert.equal(neverBackedUpWithData.shouldShow, true);
  assert.equal(neverBackedUpWithData.title, 'Backup Pending');
  assert.equal(
    neverBackedUpWithData.message,
    'You have not taken a backup yet. Take a backup to keep your data safe.'
  );

  // Case 2: Last backup 8 days ago -> shows banner with exact day count
  const eightDaysOld = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: now - 8 * dayMs,
    snoozedUntil: null,
    nowMs: now,
  });
  assert.equal(eightDaysOld.shouldShow, true);
  assert.equal(eightDaysOld.title, 'Backup Pending');
  assert.equal(
    eightDaysOld.message,
    'Last backup was 8 days ago. Take a fresh backup to keep your data safe.'
  );
  assert.equal(eightDaysOld.daysSinceBackup, 8);

  // Case 3: Last backup 2 days ago -> no banner
  const twoDaysOld = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: now - 2 * dayMs,
    snoozedUntil: null,
    nowMs: now,
  });
  assert.equal(twoDaysOld.shouldShow, false);

  // Case 5: Backup export done right now -> banner disappears immediately
  const afterExport = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: now,
    snoozedUntil: null,
    nowMs: now,
  });
  assert.equal(afterExport.shouldShow, false);

  // Case 6: Remind Tomorrow hides banner for 24h, then reappears after 1 day passes
  const snoozedUntil = now + BACKUP_REMINDER_SNOOZE_MS;
  const hiddenDuringSnooze = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: now - 8 * dayMs,
    snoozedUntil,
    nowMs: now + BACKUP_REMINDER_SNOOZE_MS - 1000,
  });
  assert.equal(hiddenDuringSnooze.shouldShow, false);

  const reappearedAfterOneDay = evaluateHomeBackupReminder({
    hasData: true,
    lastBackupAt: now - 8 * dayMs,
    snoozedUntil,
    nowMs: now + BACKUP_REMINDER_SNOOZE_MS,
  });
  assert.equal(reappearedAfterOneDay.shouldShow, true);
  assert.equal(
    reappearedAfterOneDay.message,
    'Last backup was 9 days ago. Take a fresh backup to keep your data safe.'
  );
});

test('buildBackupFilename always returns fixed Siddhivinayak-Backup.json', () => {
  const ts = new Date(2026, 11, 17, 10, 0, 0).getTime();
  assert.equal(buildBackupFilename(ts), FIXED_BACKUP_FILENAME);
  assert.equal(buildBackupFilename(), 'Siddhivinayak-Backup.json');
});

test('validateSerializedBackupCompleteness verifies structure and payload completeness', () => {
  const payload: AppBackupPayload = {
    schema: BACKUP_SCHEMA_ID,
    version: 1,
    exportedAt: 1700000000000,
    lastBackupAt: 1700000000000,
    authAccount: null,
    products: [
      {
        id: 'p1',
        name: 'Zinc EDTA',
        doseValue: 250,
        formulation: 'Powder',
        information: 'Micronutrient',
        createdAt: 1699900000000,
        updatedAt: 1699900000000,
      },
    ],
    basalDoses: [],
    template: null,
    history: [],
  };

  const validJson = serializeBackupPayload(payload);
  assert.equal(validateSerializedBackupCompleteness(validJson, payload).ok, true);
  assert.equal(validateSerializedBackupCompleteness('', payload).ok, false);

  const truncated = validJson.slice(0, Math.floor(validJson.length / 2));
  assert.equal(validateSerializedBackupCompleteness(truncated, payload).ok, false);

  const missingProductPayload: AppBackupPayload = {...payload, products: []};
  assert.equal(
    validateSerializedBackupCompleteness(serializeBackupPayload(missingProductPayload), payload).ok,
    false
  );

  const payloadWithContacts: AppBackupPayload = {
    ...payload,
    contacts: [
      {
        id: 'cnt_1',
        name: 'Ramesh Patil',
        mobile: '9876543210',
        createdAt: 1699950000000,
        updatedAt: 1699950000000,
      },
    ],
  };
  const jsonWithContacts = serializeBackupPayload(payloadWithContacts);
  const parsedWithContacts = validateSerializedBackupCompleteness(jsonWithContacts, payloadWithContacts);
  assert.equal(parsedWithContacts.ok, true);
  if (parsedWithContacts.ok) {
    assert.deepEqual(parsedWithContacts.payload.contacts, payloadWithContacts.contacts);
  }

  // Legacy backup without contacts field restores cleanly without error
  const legacyParsed = parseAndValidateBackupJson(validJson);
  assert.equal(legacyParsed.ok, true);
  if (legacyParsed.ok) {
    assert.equal(legacyParsed.payload.contacts, undefined);
  }

  // Missing contacts when expected fails completeness check
  assert.equal(validateSerializedBackupCompleteness(validJson, payloadWithContacts).ok, false);
});
