import {Capacitor} from '@capacitor/core';
import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {
  FIXED_BACKUP_ANDROID_PATH,
  FIXED_BACKUP_DISPLAY_LOCATION,
  FIXED_BACKUP_FILENAME,
  FIXED_BACKUP_FOLDER,
  FIXED_BACKUP_PREVIOUS_ANDROID_PATH,
  serializeBackupPayload,
  validateSerializedBackupCompleteness,
  type AppBackupPayload,
} from './backupLogic';
import {buildTimestampedSampleFileName} from './productImportLogic';
import {
  WHATSAPP_DIRECT_OPEN_FAILED_FALLBACK_MESSAGE,
  WHATSAPP_NOT_INSTALLED_FALLBACK_MESSAGE,
  buildWhatsAppJid,
  tryNativeDirectWhatsAppShare,
  type DirectWhatsAppFailureReason,
  type DirectWhatsAppShareResult,
} from './whatsappShare';

export type ExportMode = 'share' | 'download';

export type ExportOutcome = 'shared' | 'downloaded' | 'downloaded-fallback' | 'cancelled';

export interface ExportPlatformAdapter {
  isNativePlatform: () => boolean;
  writeCacheFile: (fileName: string, base64Data: string) => Promise<{uri: string}>;
  savePublicFile?: (
    fileName: string,
    base64Data: string
  ) => Promise<{uri: string; folderName: string}>;
  nativeShare: (options: {
    title?: string;
    text?: string;
    files: string[];
    dialogTitle?: string;
  }) => Promise<void>;
  shareToWhatsApp?: (options: {
    fileUri: string;
    jid: string;
  }) => Promise<DirectWhatsAppShareResult>;
  browserShare?: (payload: ShareData) => Promise<boolean>;
  browserDownload?: (blob: Blob, fileName: string) => void;
}

export interface ShareOrDownloadOptions {
  mode?: ExportMode;
  title?: string;
  text?: string;
  dialogTitle?: string;
  whatsappMobile?: string | null;
  onDirectWhatsAppFallback?: (info: {
    reason: DirectWhatsAppFailureReason;
    message: string;
  }) => void;
  platformOverride?: ExportPlatformAdapter;
}

export function isShareCancelledError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return /\b(cancel|canceled|cancelled|dismissed|abort|aborted)\b/i.test(err);
  }
  if (err instanceof Error) {
    if (err.name === 'AbortError') return true;
    return /\b(cancel|canceled|cancelled|dismissed|abort|aborted)\b/i.test(err.message);
  }
  if (typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return /\b(cancel|canceled|cancelled|dismissed|abort|aborted)\b/i.test(err.message);
  }
  return false;
}

export function isShareUnsupportedError(err: unknown): boolean {
  if (!err) return false;
  if (typeof TypeError !== 'undefined' && err instanceof TypeError) {
    return true;
  }
  if (err instanceof Error && err.name === 'NotSupportedError') {
    return true;
  }
  return false;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
    return new Uint8Array(Buffer.from(cleaned, 'base64'));
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function blobToBase64(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Could not read file data for export.'));
        }
      };
      reader.onerror = () => reject(new Error('Could not read file data for export.'));
      reader.readAsDataURL(blob);
    });
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('Could not encode file data for export.');
    }
    return dataUrl.slice(commaIdx + 1);
  }

  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}

function decodeStringExportInput(
  fileName: string,
  data: string,
  mimeType: string
): {base64Data: string; blob: Blob; file: File} {
  if (data.startsWith('data:')) {
    const commaIdx = data.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('Invalid file data URL for export.');
    }
    const header = data.slice(0, commaIdx);
    const payload = data.slice(commaIdx + 1);
    const mimeMatch = /data:([^;]+)/i.exec(header);
    const effectiveMime = mimeType || (mimeMatch ? mimeMatch[1] : 'application/octet-stream');

    let bytes: Uint8Array;
    let base64Data: string;
    if (header.includes(';base64')) {
      base64Data = payload.replace(/\s+/g, '');
      bytes = base64ToUint8Array(base64Data);
    } else {
      const decoded = decodeURIComponent(payload);
      bytes = new TextEncoder().encode(decoded);
      base64Data = bytesToBase64(bytes);
    }

    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], {type: effectiveMime});
    const file =
      typeof File !== 'undefined'
        ? new File([arrayBuffer], fileName, {type: effectiveMime})
        : (blob as unknown as File);
    return {base64Data, blob, file};
  }

  const effectiveMime = mimeType || 'application/octet-stream';
  const base64Data = data.replace(/\s+/g, '');
  const bytes = base64ToUint8Array(base64Data);
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {type: effectiveMime});
  const file =
    typeof File !== 'undefined'
      ? new File([arrayBuffer], fileName, {type: effectiveMime})
      : (blob as unknown as File);
  return {base64Data, blob, file};
}

function prepareWebBlobAndFile(
  fileName: string,
  data: Blob | string,
  mimeType: string
): {blob: Blob; file: File} {
  if (typeof data !== 'string') {
    const normalizedMime = mimeType || data.type || 'application/octet-stream';
    const file =
      typeof File !== 'undefined' && data instanceof File && data.name === fileName
        ? data
        : typeof File !== 'undefined'
          ? new File([data], fileName, {type: normalizedMime})
          : (data as unknown as File);
    return {blob: data, file};
  }

  const decoded = decodeStringExportInput(fileName, data, mimeType);
  return {blob: decoded.blob, file: decoded.file};
}

async function normalizeExportInput(
  fileName: string,
  data: Blob | string,
  mimeType: string
): Promise<{base64Data: string; blob: Blob; file: File}> {
  if (typeof data !== 'string') {
    const {blob, file} = prepareWebBlobAndFile(fileName, data, mimeType);
    const base64Data = await blobToBase64(data);
    return {base64Data, blob, file};
  }

  return decodeStringExportInput(fileName, data, mimeType);
}

export function triggerBrowserBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

const defaultPlatformAdapter: ExportPlatformAdapter = {
  isNativePlatform: () => Capacitor.isNativePlatform(),
  writeCacheFile: async (fileName: string, base64Data: string) => {
    const result = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });
    return {uri: result.uri};
  },
  savePublicFile: async (fileName: string, base64Data: string) => {
    const result = await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });
    return {uri: result.uri, folderName: 'Documents'};
  },
  nativeShare: async (shareOptions) => {
    await Share.share(shareOptions);
  },
  shareToWhatsApp: (opts) => tryNativeDirectWhatsAppShare(opts),
  browserShare: async (payload: ShareData) => {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }

    let canShareFiles = false;
    try {
      canShareFiles = navigator.canShare(payload);
    } catch {
      return false;
    }

    if (!canShareFiles) {
      return false;
    }
    await navigator.share(payload);
    return true;
  },
  browserDownload: triggerBrowserBlobDownload,
};

export async function shareOrDownloadFile(
  fileName: string,
  data: Blob | string,
  mimeType: string,
  options: ShareOrDownloadOptions = {}
): Promise<{
  outcome: ExportOutcome;
  savedFolder?: string;
  savedUri?: string;
  shareChannel?: 'whatsapp-direct' | 'share-sheet-fallback';
  fallbackNotice?: string;
}> {
  const mode: ExportMode = options.mode ?? 'share';
  const adapter = options.platformOverride ?? defaultPlatformAdapter;

  if (adapter.isNativePlatform()) {
    const normalized = await normalizeExportInput(fileName, data, mimeType);

    if (mode === 'download') {
      if (!adapter.savePublicFile) {
        throw new Error(`Could not save ${fileName} to phone storage: storage plugin unavailable.`);
      }
      let saved: {uri: string; folderName: string};
      try {
        saved = await adapter.savePublicFile(fileName, normalized.base64Data);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err ?? '');
        throw new Error(
          detail
            ? `Could not save ${fileName} to Documents folder: ${detail}`
            : `Could not save ${fileName} to Documents folder.`
        );
      }
      return {
        outcome: 'downloaded',
        savedFolder: saved.folderName || 'Documents',
        savedUri: saved.uri,
      };
    }

    let written: {uri: string};
    try {
      written = await adapter.writeCacheFile(fileName, normalized.base64Data);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err ?? '');
      throw new Error(
        detail
          ? `Could not prepare ${fileName} on device storage: ${detail}`
          : `Could not prepare ${fileName} on device storage.`
      );
    }

    if (!written?.uri) {
      throw new Error(`Could not create local file URI for ${fileName}.`);
    }

    const whatsappJid = buildWhatsAppJid(options.whatsappMobile);
    let fallbackNotice: string | undefined;

    if (whatsappJid) {
      const directShareFn = adapter.shareToWhatsApp ?? defaultPlatformAdapter.shareToWhatsApp;
      let directResult: DirectWhatsAppShareResult;
      try {
        directResult = directShareFn
          ? await directShareFn({fileUri: written.uri, jid: whatsappJid})
          : {opened: false, reason: 'launch_failed'};
      } catch (err) {
        directResult = {
          opened: false,
          reason: 'launch_failed',
          message: err instanceof Error ? err.message : String(err ?? ''),
        };
      }

      if (directResult.opened) {
        return {outcome: 'shared', shareChannel: 'whatsapp-direct'};
      }

      const reason: DirectWhatsAppFailureReason = directResult.reason ?? 'launch_failed';
      fallbackNotice =
        reason === 'whatsapp_not_installed'
          ? WHATSAPP_NOT_INSTALLED_FALLBACK_MESSAGE
          : WHATSAPP_DIRECT_OPEN_FAILED_FALLBACK_MESSAGE;

      options.onDirectWhatsAppFallback?.({
        reason,
        message: fallbackNotice,
      });
    }

    try {
      await adapter.nativeShare({
        title: options.title ?? fileName,
        text: options.text ?? fileName,
        files: [written.uri],
        dialogTitle: options.dialogTitle ?? options.title ?? fileName,
      });
      if (fallbackNotice) {
        return {
          outcome: 'shared',
          shareChannel: 'share-sheet-fallback',
          fallbackNotice,
        };
      }
      return {outcome: 'shared'};
    } catch (err) {
      if (isShareCancelledError(err)) {
        return {outcome: 'cancelled'};
      }
      const detail = err instanceof Error ? err.message : String(err ?? '');
      throw new Error(
        detail
          ? `Could not open Android share options for ${fileName}: ${detail}`
          : `Could not open Android share options for ${fileName}.`
      );
    }
  }

  // Web / PWA: keep execution synchronous until navigator.share(...) so user gesture does not expire
  const {blob, file} = prepareWebBlobAndFile(fileName, data, mimeType);
  const runBrowserDownload = adapter.browserDownload ?? triggerBrowserBlobDownload;

  if (mode === 'download') {
    runBrowserDownload(blob, fileName);
    return {outcome: 'downloaded'};
  }

  // Strictly file-only Web Share payload (never include text, title, or url for WhatsApp Web compatibility)
  const sharePayload: ShareData = {files: [file]};
  const runBrowserShare = adapter.browserShare ?? defaultPlatformAdapter.browserShare!;
  try {
    const shared = await runBrowserShare(sharePayload);
    if (shared) {
      return {outcome: 'shared'};
    }
  } catch (err) {
    if (isShareCancelledError(err)) {
      return {outcome: 'cancelled'};
    }
    if (isShareUnsupportedError(err)) {
      runBrowserDownload(blob, fileName);
      return {outcome: 'downloaded-fallback'};
    }
    throw err;
  }

  runBrowserDownload(blob, fileName);
  return {outcome: 'downloaded-fallback'};
}

export interface SampleCsvDownloadResult {
  outcome: 'saved' | 'shared' | 'cancelled';
  fileName: string;
  savedFolder?: string;
}

export interface SampleCsvDownloadOptions {
  platformOverride?: ExportPlatformAdapter;
  now?: Date;
}

/**
 * Saves/downloads a sample CSV template safely across both Browser and Android APK:
 * - Browser: normal file download.
 * - Android APK: saves directly to Documents folder; if an older install owns the target filename
 *   (or Documents throws under scoped storage), retries with a timestamped name and falls back
 *   to Android Share Sheet so the user can save or share the sample CSV cleanly.
 */
export async function downloadSampleProductCsv(
  sampleFileName: string,
  csvContent: string,
  boxTitle: string,
  options: SampleCsvDownloadOptions = {}
): Promise<SampleCsvDownloadResult> {
  const mimeType = 'text/csv;charset=utf-8';
  const blob = new Blob([csvContent], {type: mimeType});
  const isNative = options.platformOverride
    ? options.platformOverride.isNativePlatform()
    : Capacitor.isNativePlatform();

  if (!isNative) {
    await shareOrDownloadFile(sampleFileName, blob, mimeType, {
      mode: 'download',
      title: sampleFileName,
      text: `${boxTitle} Sample CSV`,
      platformOverride: options.platformOverride,
    });
    return {
      outcome: 'saved',
      fileName: sampleFileName,
    };
  }

  try {
    const res = await shareOrDownloadFile(sampleFileName, blob, mimeType, {
      mode: 'download',
      title: sampleFileName,
      text: `${boxTitle} Sample CSV`,
      platformOverride: options.platformOverride,
    });
    return {
      outcome: 'saved',
      fileName: sampleFileName,
      savedFolder: res.savedFolder ?? 'Documents',
    };
  } catch (primaryErr) {
    const timestampedName = buildTimestampedSampleFileName(sampleFileName, options.now);
    try {
      const retryRes = await shareOrDownloadFile(timestampedName, blob, mimeType, {
        mode: 'download',
        title: timestampedName,
        text: `${boxTitle} Sample CSV`,
        platformOverride: options.platformOverride,
      });
      return {
        outcome: 'saved',
        fileName: timestampedName,
        savedFolder: retryRes.savedFolder ?? 'Documents',
      };
    } catch {
      try {
        const shareRes = await shareOrDownloadFile(sampleFileName, blob, mimeType, {
          mode: 'share',
          title: sampleFileName,
          text: `${boxTitle} Sample CSV`,
          dialogTitle: `Save or Share ${sampleFileName}`,
          platformOverride: options.platformOverride,
        });
        if (shareRes.outcome === 'cancelled') {
          return {
            outcome: 'cancelled',
            fileName: sampleFileName,
          };
        }
        return {
          outcome: 'shared',
          fileName: sampleFileName,
        };
      } catch (shareErr) {
        const primaryMsg = primaryErr instanceof Error ? primaryErr.message : '';
        const shareMsg = shareErr instanceof Error ? shareErr.message : '';
        throw new Error(
          primaryMsg || shareMsg || `Could not save ${sampleFileName} on this device.`
        );
      }
    }
  }
}

export interface NativeBackupFsAdapter {
  isNativePlatform: () => boolean;
  ensureFolder: (folderPath: string) => Promise<void>;
  fileExists: (path: string) => Promise<boolean>;
  readUtf8File: (path: string) => Promise<string>;
  writeUtf8File: (path: string, content: string) => Promise<{uri: string}>;
  browserDownload?: (blob: Blob, fileName: string) => void;
}

export interface FixedBackupSaveResult {
  platform: 'native' | 'web';
  fileName: string;
  displayLocation: string;
  savedUri?: string;
  hadPreviousCopy: boolean;
}

const defaultNativeBackupFsAdapter: NativeBackupFsAdapter = {
  isNativePlatform: () => Capacitor.isNativePlatform(),
  ensureFolder: async (folderPath: string) => {
    let existsAsDir = false;
    try {
      const info = await Filesystem.stat({
        path: folderPath,
        directory: Directory.Documents,
      });
      if (info.type === 'directory') {
        existsAsDir = true;
      } else {
        throw new Error(
          `Cannot create Documents/${folderPath} because a file with the same name already exists.`
        );
      }
    } catch (statErr) {
      if (
        statErr instanceof Error &&
        statErr.message.startsWith('Cannot create Documents/')
      ) {
        throw statErr;
      }
    }

    if (!existsAsDir) {
      try {
        await Filesystem.mkdir({
          path: folderPath,
          directory: Directory.Documents,
          recursive: true,
        });
      } catch (mkdirErr) {
        const msg = mkdirErr instanceof Error ? mkdirErr.message : String(mkdirErr ?? '');
        if (!/already exists/i.test(msg)) {
          throw mkdirErr;
        }
      }
    }
  },
  fileExists: async (path: string) => {
    try {
      const info = await Filesystem.stat({
        path,
        directory: Directory.Documents,
      });
      return info.type === 'file';
    } catch {
      return false;
    }
  },
  readUtf8File: async (path: string) => {
    const res = await Filesystem.readFile({
      path,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    });
    if (typeof res.data === 'string') {
      return res.data;
    }
    return await res.data.text();
  },
  writeUtf8File: async (path: string, content: string) => {
    const res = await Filesystem.writeFile({
      path,
      data: content,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return {uri: res.uri};
  },
  browserDownload: triggerBrowserBlobDownload,
};

function formatBackupFsError(context: string, err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err ?? '');
  if (/permission|eacces|denied/i.test(detail)) {
    return `${context} Android denied access to the Documents/Siddhivinayak folder. If you reinstalled the app over an older backup file, delete or rename the old file in your Files app and try again.`;
  }
  return detail ? `${context} (${detail})` : context;
}

export async function saveFixedBackupFile(
  payload: AppBackupPayload,
  options: {fsAdapter?: NativeBackupFsAdapter} = {}
): Promise<FixedBackupSaveResult> {
  const adapter = options.fsAdapter ?? defaultNativeBackupFsAdapter;

  let jsonText = '';
  try {
    jsonText = serializeBackupPayload(payload);
  } catch (err) {
    throw new Error(
      formatBackupFsError(
        'Could not prepare the backup file. Existing backup files were left untouched.',
        err
      )
    );
  }

  const preCheck = validateSerializedBackupCompleteness(jsonText, payload);
  if (!preCheck.ok) {
    throw new Error(
      `${preCheck.error} Existing backup files were left untouched.`
    );
  }

  if (!adapter.isNativePlatform()) {
    const blob = new Blob([jsonText], {type: 'application/json'});
    const runBrowserDownload = adapter.browserDownload ?? triggerBrowserBlobDownload;
    runBrowserDownload(blob, FIXED_BACKUP_FILENAME);
    return {
      platform: 'web',
      fileName: FIXED_BACKUP_FILENAME,
      displayLocation: FIXED_BACKUP_FILENAME,
      hadPreviousCopy: false,
    };
  }

  try {
    await adapter.ensureFolder(FIXED_BACKUP_FOLDER);
  } catch (err) {
    throw new Error(
      formatBackupFsError(
        `Could not open or create Documents/${FIXED_BACKUP_FOLDER}. Any existing backup file was left untouched.`,
        err
      )
    );
  }

  const hadPreviousCopy = await adapter.fileExists(FIXED_BACKUP_ANDROID_PATH);
  let previousBackupText: string | null = null;

  if (hadPreviousCopy) {
    try {
      previousBackupText = await adapter.readUtf8File(FIXED_BACKUP_ANDROID_PATH);
    } catch (err) {
      throw new Error(
        formatBackupFsError(
          `Could not read the existing ${FIXED_BACKUP_DISPLAY_LOCATION} before creating the safety copy. Existing backup was left untouched.`,
          err
        )
      );
    }

    try {
      await adapter.writeUtf8File(FIXED_BACKUP_PREVIOUS_ANDROID_PATH, previousBackupText);
    } catch (err) {
      throw new Error(
        formatBackupFsError(
          `Could not save the safety copy to Documents/${FIXED_BACKUP_PREVIOUS_ANDROID_PATH}. Your main backup remains untouched.`,
          err
        )
      );
    }
  }

  try {
    const writeRes = await adapter.writeUtf8File(FIXED_BACKUP_ANDROID_PATH, jsonText);
    const writtenText = await adapter.readUtf8File(FIXED_BACKUP_ANDROID_PATH);
    const postCheck = validateSerializedBackupCompleteness(writtenText, payload);
    if (!postCheck.ok) {
      throw new Error(postCheck.error);
    }
    return {
      platform: 'native',
      fileName: FIXED_BACKUP_FILENAME,
      displayLocation: FIXED_BACKUP_DISPLAY_LOCATION,
      savedUri: writeRes.uri,
      hadPreviousCopy,
    };
  } catch (err) {
    if (previousBackupText !== null) {
      try {
        await adapter.writeUtf8File(FIXED_BACKUP_ANDROID_PATH, previousBackupText);
      } catch {
        // Safety copy in Siddhivinayak-Backup-Previous.json still remains intact
      }
    }
    throw new Error(
      formatBackupFsError(
        `Could not save backup to ${FIXED_BACKUP_DISPLAY_LOCATION}. Your previous backup remains untouched.`,
        err
      )
    );
  }
}

