import assert from 'node:assert/strict';
import test from 'node:test';
import {
  downloadSampleProductCsv,
  isShareCancelledError,
  shareOrDownloadFile,
  type ExportPlatformAdapter,
} from './exportFile';

test('isShareCancelledError detects Web AbortError and Capacitor Share cancel messages without swallowing real errors', () => {
  const abortErr = new Error('Share aborted');
  abortErr.name = 'AbortError';
  assert.equal(isShareCancelledError(abortErr), true);
  assert.equal(isShareCancelledError(new Error('Share canceled')), true);
  assert.equal(isShareCancelledError(new Error('User cancelled share sheet')), true);
  assert.equal(isShareCancelledError('Share dismissed'), true);

  assert.equal(isShareCancelledError(new Error('Permission denied')), false);
  assert.equal(isShareCancelledError(new Error('Disk full')), false);
  assert.equal(isShareCancelledError(null), false);
});

test('shareOrDownloadFile uses Cache + Share Sheet for mode share, and saves directly to Documents without Share Sheet for mode download on native APK', async () => {
  const cacheWrites: Array<{fileName: string; base64Data: string}> = [];
  const documentSaves: Array<{fileName: string; base64Data: string}> = [];
  const shares: Array<{title?: string; text?: string; files: string[]}> = [];

  const adapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async (fileName, base64Data) => {
      cacheWrites.push({fileName, base64Data});
      return {uri: `file:///data/user/0/com.siddhivinayak.agriconsultancy/cache/${fileName}`};
    },
    savePublicFile: async (fileName, base64Data) => {
      documentSaves.push({fileName, base64Data});
      return {
        uri: `file:///storage/emulated/0/Documents/${fileName}`,
        folderName: 'Documents',
      };
    },
    nativeShare: async (opts) => {
      shares.push({title: opts.title, text: opts.text, files: opts.files});
    },
  };

  const samplePngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  const resShare = await shareOrDownloadFile(
    'रमेश_पाटील_18Dec2026.png',
    samplePngDataUrl,
    'image/png',
    {
      mode: 'share',
      title: 'रमेश_पाटील_18Dec2026.png',
      text: 'रमेश पाटील A4 Schedule',
      platformOverride: adapter,
    }
  );
  assert.deepEqual(resShare, {outcome: 'shared'});

  const resDownload = await shareOrDownloadFile(
    'रमेश_पाटील_18Dec2026.png',
    samplePngDataUrl,
    'image/png',
    {
      mode: 'download',
      title: 'रमेश_पाटील_18Dec2026.png',
      text: 'रमेश पाटील A4 Schedule',
      platformOverride: adapter,
    }
  );
  assert.deepEqual(resDownload, {
    outcome: 'downloaded',
    savedFolder: 'Documents',
    savedUri: 'file:///storage/emulated/0/Documents/रमेश_पाटील_18Dec2026.png',
  });

  assert.equal(cacheWrites.length, 1);
  assert.equal(shares.length, 1);
  assert.equal(documentSaves.length, 1);
  assert.equal(documentSaves[0].fileName, 'रमेश_पाटील_18Dec2026.png');
  assert.equal(documentSaves[0].base64Data.startsWith('iVBORw0KGgo'), true);
});

test('shareOrDownloadFile encodes UTF-8 JSON Backup Blob cleanly to Documents on native APK export without Share Sheet', async () => {
  const documentSaves: Array<{fileName: string; base64Data: string}> = [];
  const shares: Array<{title?: string; text?: string; files: string[]}> = [];

  const jsonText = JSON.stringify({
    schema: 'siddhivinayak-agri-backup',
    version: 1,
    farmer: 'रमेश पाटील',
  });
  const backupBlob = new Blob([jsonText], {type: 'application/json'});

  const adapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async () => {
      throw new Error('Should not write to cache on download');
    },
    savePublicFile: async (fileName, base64Data) => {
      documentSaves.push({fileName, base64Data});
      return {
        uri: `file:///storage/emulated/0/Documents/${fileName}`,
        folderName: 'Documents',
      };
    },
    nativeShare: async (opts) => {
      shares.push({title: opts.title, text: opts.text, files: opts.files});
    },
  };

  const result = await shareOrDownloadFile(
    'siddhivinayak-backup-2026-12-18.json',
    backupBlob,
    'application/json',
    {
      mode: 'download',
      title: 'siddhivinayak-backup-2026-12-18.json',
      text: 'Siddhivinayak Agri Consultancy Backup',
      platformOverride: adapter,
    }
  );

  assert.deepEqual(result, {
    outcome: 'downloaded',
    savedFolder: 'Documents',
    savedUri: 'file:///storage/emulated/0/Documents/siddhivinayak-backup-2026-12-18.json',
  });
  assert.equal(shares.length, 0);
  assert.equal(documentSaves.length, 1);
  assert.equal(documentSaves[0].fileName, 'siddhivinayak-backup-2026-12-18.json');
  const roundTripJson = Buffer.from(documentSaves[0].base64Data, 'base64').toString('utf8');
  assert.equal(roundTripJson, jsonText);
});

test('shareOrDownloadFile handles native share cancellation quietly and surfaces real download errors without opening Share Sheet', async () => {
  let shareCalledOnDownloadError = false;
  const cancelAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async (fileName) => ({uri: `file:///cache/${fileName}`}),
    nativeShare: async () => {
      throw new Error('Share canceled');
    },
  };

  const cancelRes = await shareOrDownloadFile('Schedule.png', 'aGVsbG8=', 'image/png', {
    mode: 'share',
    platformOverride: cancelAdapter,
  });
  assert.deepEqual(cancelRes, {outcome: 'cancelled'});

  const failSaveAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async () => {
      throw new Error('Should not write to cache on download');
    },
    savePublicFile: async () => {
      throw new Error('Permission denied on Documents');
    },
    nativeShare: async () => {
      shareCalledOnDownloadError = true;
    },
  };

  await assert.rejects(
    () =>
      shareOrDownloadFile('Schedule.png', 'aGVsbG8=', 'image/png', {
        mode: 'download',
        platformOverride: failSaveAdapter,
      }),
    /Could not save Schedule\.png to Documents folder: Permission denied on Documents/
  );
  assert.equal(shareCalledOnDownloadError, false);
});

test('shareOrDownloadFile preserves Web/PWA image-only share and blob download fallback', async () => {
  const webDownloads: string[] = [];
  const webSharePayloads: ShareData[] = [];

  const webAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => false,
    writeCacheFile: async () => {
      throw new Error('Should not write native cache on web');
    },
    nativeShare: async () => {
      throw new Error('Should not call native share on web');
    },
    browserShare: async (payload) => {
      webSharePayloads.push(payload);
      return true;
    },
    browserDownload: (_blob, fileName) => {
      webDownloads.push(fileName);
    },
  };

  const blob = new Blob(['fake-png'], {type: 'image/png'});
  const shareRes = await shareOrDownloadFile('Ramesh_18Dec2026.png', blob, 'image/png', {
    mode: 'share',
    title: 'Ignored on Web',
    text: 'Ignored on Web',
    platformOverride: webAdapter,
  });
  assert.deepEqual(shareRes, {outcome: 'shared'});
  assert.deepEqual(Object.keys(webSharePayloads[0]), ['files']);

  const downloadRes = await shareOrDownloadFile('backup.json', blob, 'application/json', {
    mode: 'download',
    platformOverride: webAdapter,
  });
  assert.deepEqual(downloadRes, {outcome: 'downloaded'});
  assert.deepEqual(webDownloads, ['backup.json']);

  const fallbackAdapter: ExportPlatformAdapter = {
    ...webAdapter,
    browserShare: async () => false,
  };
  const fallbackRes = await shareOrDownloadFile('Fallback.png', blob, 'image/png', {
    mode: 'share',
    platformOverride: fallbackAdapter,
  });
  assert.deepEqual(fallbackRes, {outcome: 'downloaded-fallback'});
  assert.deepEqual(webDownloads, ['backup.json', 'Fallback.png']);
});

test('shareOrDownloadFile invokes Web browserShare synchronously in the same user-gesture call stack and handles AbortError / unsupported fallback', async () => {
  const prebuiltFile = new File(['png-bytes'], 'Ramesh_18Dec2026.png', {type: 'image/png'});
  const downloads: string[] = [];
  let invokedSynchronously = false;
  let afterSyncCall = false;

  const syncShareAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => false,
    writeCacheFile: async () => {
      throw new Error('Should not write native cache on web');
    },
    nativeShare: async () => {
      throw new Error('Should not call native share on web');
    },
    browserShare: async (payload) => {
      invokedSynchronously = !afterSyncCall;
      assert.equal(payload.files?.[0], prebuiltFile);
      return true;
    },
    browserDownload: (_blob, name) => {
      downloads.push(name);
    },
  };

  const sharePromise = shareOrDownloadFile('Ramesh_18Dec2026.png', prebuiltFile, 'image/png', {
    mode: 'share',
    platformOverride: syncShareAdapter,
  });
  afterSyncCall = true;

  assert.deepEqual(await sharePromise, {outcome: 'shared'});
  assert.equal(invokedSynchronously, true);
  assert.deepEqual(downloads, []);

  // AbortError must cancel quietly without falling back to download or throwing
  const abortAdapter: ExportPlatformAdapter = {
    ...syncShareAdapter,
    browserShare: async () => {
      const err = new Error('Share canceled by user');
      err.name = 'AbortError';
      throw err;
    },
  };
  const abortResult = await shareOrDownloadFile('Ramesh_18Dec2026.png', prebuiltFile, 'image/png', {
    mode: 'share',
    platformOverride: abortAdapter,
  });
  assert.deepEqual(abortResult, {outcome: 'cancelled'});
  assert.deepEqual(downloads, []);

  // TypeError / NotSupportedError must fall back cleanly to download
  const unsupportedAdapter: ExportPlatformAdapter = {
    ...syncShareAdapter,
    browserShare: async () => {
      throw new TypeError('Sharing files is not supported');
    },
  };
  const unsupportedResult = await shareOrDownloadFile(
    'Ramesh_18Dec2026.png',
    prebuiltFile,
    'image/png',
    {
      mode: 'share',
      platformOverride: unsupportedAdapter,
    }
  );
  assert.deepEqual(unsupportedResult, {outcome: 'downloaded-fallback'});
  assert.deepEqual(downloads, ['Ramesh_18Dec2026.png']);
});

test('downloadSampleProductCsv preserves browser download and handles native Documents, scoped-storage retry, Share fallback, cancel, and errors', async () => {
  const browserDownloads: string[] = [];
  const webAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => false,
    writeCacheFile: async () => {
      throw new Error('Not native');
    },
    nativeShare: async () => {
      throw new Error('Not native');
    },
    browserDownload: (_blob, fileName) => {
      browserDownloads.push(fileName);
    },
  };

  const webRes = await downloadSampleProductCsv(
    'spray-sample.csv',
    'Name,Dose,Unit\r\nScore,100,ml',
    'Spray Products',
    {platformOverride: webAdapter}
  );
  assert.deepEqual(webRes, {outcome: 'saved', fileName: 'spray-sample.csv'});
  assert.deepEqual(browserDownloads, ['spray-sample.csv']);

  // Native 1: primary Documents write succeeds directly
  const savedNames: string[] = [];
  const nativeOkAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async (f) => ({uri: `file:///cache/${f}`}),
    savePublicFile: async (fileName) => {
      savedNames.push(fileName);
      return {uri: `file:///Documents/${fileName}`, folderName: 'Documents'};
    },
    nativeShare: async () => {
      throw new Error('Should not open share sheet when Documents save succeeds');
    },
  };
  const nativeOk = await downloadSampleProductCsv(
    'drip-sample.csv',
    'Name,Dose,Unit\r\nNPK,5,kg',
    'Drip Products',
    {platformOverride: nativeOkAdapter}
  );
  assert.deepEqual(nativeOk, {
    outcome: 'saved',
    fileName: 'drip-sample.csv',
    savedFolder: 'Documents',
  });
  assert.deepEqual(savedNames, ['drip-sample.csv']);

  // Native 2: primary filename throws EACCES (e.g. owned by old install) -> timestamped retry succeeds
  const retryAttempts: string[] = [];
  const fixedDate = new Date(2026, 11, 18, 10, 15, 30);
  const retryAdapter: ExportPlatformAdapter = {
    ...nativeOkAdapter,
    savePublicFile: async (fileName) => {
      retryAttempts.push(fileName);
      if (fileName === 'basal-dose-sample.csv') {
        throw new Error('EACCES: permission denied');
      }
      return {uri: `file:///Documents/${fileName}`, folderName: 'Documents'};
    },
  };
  const retryRes = await downloadSampleProductCsv(
    'basal-dose-sample.csv',
    'Name,Dose,Unit\r\nDAP,50,gm',
    'Basal Dose Products',
    {platformOverride: retryAdapter, now: fixedDate}
  );
  assert.deepEqual(retryRes, {
    outcome: 'saved',
    fileName: 'basal-dose-sample_20261218_101530.csv',
    savedFolder: 'Documents',
  });
  assert.deepEqual(retryAttempts, [
    'basal-dose-sample.csv',
    'basal-dose-sample_20261218_101530.csv',
  ]);

  // Native 3: Documents unavailable -> Share Sheet fallback succeeds
  const sharedFiles: string[] = [];
  const shareFallbackAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async (f) => ({uri: `file:///cache/${f}`}),
    savePublicFile: async () => {
      throw new Error('Storage permission denied');
    },
    nativeShare: async (opts) => {
      sharedFiles.push(...opts.files);
    },
  };
  const sharedRes = await downloadSampleProductCsv(
    'spray-sample.csv',
    'Name,Dose,Unit\r\nScore,100,ml',
    'Spray Products',
    {platformOverride: shareFallbackAdapter}
  );
  assert.deepEqual(sharedRes, {outcome: 'shared', fileName: 'spray-sample.csv'});
  assert.deepEqual(sharedFiles, ['file:///cache/spray-sample.csv']);

  // Native 4: Share fallback cancelled by user -> quiet cancelled outcome
  const shareCancelAdapter: ExportPlatformAdapter = {
    ...shareFallbackAdapter,
    nativeShare: async () => {
      throw new Error('Share canceled');
    },
  };
  const cancelRes = await downloadSampleProductCsv(
    'spray-sample.csv',
    'Name,Dose,Unit\r\nScore,100,ml',
    'Spray Products',
    {platformOverride: shareCancelAdapter}
  );
  assert.deepEqual(cancelRes, {outcome: 'cancelled', fileName: 'spray-sample.csv'});

  // Native 5: Both Documents and Share fail -> surfaces real clear error
  const failAllAdapter: ExportPlatformAdapter = {
    isNativePlatform: () => true,
    writeCacheFile: async () => {
      throw new Error('Cache write failed');
    },
    savePublicFile: async () => {
      throw new Error('Documents permission denied');
    },
    nativeShare: async () => {},
  };
  await assert.rejects(
    () =>
      downloadSampleProductCsv('spray-sample.csv', 'Name,Dose,Unit', 'Spray Products', {
        platformOverride: failAllAdapter,
      }),
    /Documents permission denied/
  );
});

