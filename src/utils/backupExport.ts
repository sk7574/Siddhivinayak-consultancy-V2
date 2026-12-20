import {exportAllAppData, recordBackupCompleted} from '../db/storage';
import {BACKUP_SAVED_ANDROID_MESSAGE, type AppBackupPayload} from './backupLogic';
import {saveFixedBackupFile, type FixedBackupSaveResult, type NativeBackupFsAdapter} from './exportFile';

export interface DeviceBackupExportOutcome {
  payload: AppBackupPayload;
  saved: FixedBackupSaveResult;
  toastMessage: string;
}

export async function exportAndSaveDeviceBackup(options?: {
  fsAdapter?: NativeBackupFsAdapter;
}): Promise<DeviceBackupExportOutcome> {
  const payload = await exportAllAppData({persistTimestamp: false});
  const saved = await saveFixedBackupFile(payload, options);
  await recordBackupCompleted(payload.lastBackupAt);

  const toastMessage =
    saved.platform === 'native'
      ? BACKUP_SAVED_ANDROID_MESSAGE
      : `Backup saved as ${saved.fileName}`;

  return {
    payload,
    saved,
    toastMessage,
  };
}
