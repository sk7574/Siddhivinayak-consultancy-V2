import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildA4PreviewRenderKey,
  buildImageOnlySharePayload,
  buildScheduleImageFilename,
  dataUrlToPngFile,
  formatByteSize,
  getA4ShareButtonState,
} from './shareImage.ts';
import {createInitialScheduleDraft} from './scheduleLogic.ts';

test('buildScheduleImageFilename formats FarmerName + first Date and strips spaces/special characters', () => {
  assert.equal(
    buildScheduleImageFilename('Ramesh Patil', '18 Dec 2026'),
    'Ramesh_Patil_18Dec2026.png'
  );
  assert.equal(
    buildScheduleImageFilename('Suresh Deshmukh (Plot 4)!', '2026-12-18'),
    'Suresh_Deshmukh_Plot_4_18Dec2026.png'
  );
  assert.equal(
    buildScheduleImageFilename('  Ramesh @ Patil  ', '18/12/2026'),
    'Ramesh_Patil_18Dec2026.png'
  );
  assert.equal(buildScheduleImageFilename('Ramesh Patil', ''), 'Ramesh_Patil.png');
  assert.equal(buildScheduleImageFilename('   ', '   '), 'Schedule.png');
  assert.equal(
    buildScheduleImageFilename('रमेश पाटील', '18 Dec 2026'),
    'रमेश_पाटील_18Dec2026.png'
  );
  assert.equal(
    buildScheduleImageFilename('रमेश पाटील', '18/06/2026'),
    'रमेश_पाटील_18Jun2026.png'
  );
  assert.equal(
    buildScheduleImageFilename('श्री. ज्ञानेश्वर शिंदे (प्लॉट २)', '2026-06-18'),
    'श्री_ज्ञानेश्वर_शिंदे_प्लॉट_२_18Jun2026.png'
  );
  assert.equal(buildScheduleImageFilename('रमेश पाटील', ''), 'रमेश_पाटील.png');
});

test('buildImageOnlySharePayload strictly includes only files and never text, title, or url', () => {
  const fakeFile = {name: 'schedule.png', type: 'image/png'} as unknown as File;
  const payload = buildImageOnlySharePayload(fakeFile);

  assert.deepEqual(Object.keys(payload), ['files']);
  assert.equal(payload.files?.length, 1);
  assert.equal(payload.files?.[0], fakeFile);
  assert.equal('text' in payload, false);
  assert.equal('title' in payload, false);
  assert.equal('url' in payload, false);
});

test('formatByteSize formats KB and MB readably', () => {
  assert.equal(formatByteSize(512 * 1024), '512 KB');
  assert.equal(formatByteSize(1.5 * 1024 * 1024), '1.50 MB');
});

test('dataUrlToPngFile converts base64 data URL offline without fetch', async () => {
  const sampleBase64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const file = await dataUrlToPngFile(sampleBase64, 'offline-schedule.png');
  assert.equal(file.name, 'offline-schedule.png');
  assert.equal(file.type, 'image/png');
  assert.equal(file.size > 0, true);
});

test('getA4ShareButtonState shows Preparing... and disables button until A4 file is ready', () => {
  assert.deepEqual(
    getA4ShareButtonState({
      loadingSettings: true,
      isPreparingImage: false,
      isExporting: false,
      hasPreparedImage: false,
      hasLayoutPlan: false,
      fitsWithinPage: false,
      hasRenderError: false,
    }),
    {isPreparing: true, disabled: true, label: 'Preparing...'}
  );

  assert.deepEqual(
    getA4ShareButtonState({
      loadingSettings: false,
      isPreparingImage: true,
      isExporting: false,
      hasPreparedImage: false,
      hasLayoutPlan: true,
      fitsWithinPage: true,
      hasRenderError: false,
    }),
    {isPreparing: true, disabled: true, label: 'Preparing...'}
  );

  assert.deepEqual(
    getA4ShareButtonState({
      loadingSettings: false,
      isPreparingImage: false,
      isExporting: false,
      hasPreparedImage: true,
      hasLayoutPlan: true,
      fitsWithinPage: true,
      hasRenderError: false,
    }),
    {isPreparing: false, disabled: false, label: 'Share Image'}
  );

  assert.deepEqual(
    getA4ShareButtonState({
      loadingSettings: false,
      isPreparingImage: false,
      isExporting: false,
      hasPreparedImage: false,
      hasLayoutPlan: true,
      fitsWithinPage: false,
      hasRenderError: false,
    }),
    {isPreparing: false, disabled: true, label: 'Share Image'}
  );

  assert.deepEqual(
    getA4ShareButtonState({
      loadingSettings: false,
      isPreparingImage: false,
      isExporting: true,
      hasPreparedImage: true,
      hasLayoutPlan: true,
      fitsWithinPage: true,
      hasRenderError: false,
    }),
    {isPreparing: false, disabled: true, label: 'Share Image'}
  );
});

test('buildA4PreviewRenderKey changes when schedule data or layout settings change', () => {
  const draftA = createInitialScheduleDraft('d1', 'spray');
  draftA.farmerName = 'Ramesh Patil';
  const draftB = createInitialScheduleDraft('d1', 'spray');
  draftB.farmerName = 'Suresh Patil';

  const keyA = buildA4PreviewRenderKey(draftA, null, 25, 130);
  const keyASame = buildA4PreviewRenderKey(draftA, null, 25, 130);
  const keyFarmerChanged = buildA4PreviewRenderKey(draftB, null, 25, 130);
  const keyFontChanged = buildA4PreviewRenderKey(draftA, null, 25, 135);
  const keyTopChanged = buildA4PreviewRenderKey(draftA, null, 30, 130);

  assert.equal(keyA, keyASame);
  assert.notEqual(keyA, keyFarmerChanged);
  assert.notEqual(keyA, keyFontChanged);
  assert.notEqual(keyA, keyTopChanged);
});
