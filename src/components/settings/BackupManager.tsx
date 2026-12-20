import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  Upload,
} from 'lucide-react';
import {
  DATA_UPDATED_EVENT,
  getBackupReminderStatus,
  importAllAppData,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {exportAndSaveDeviceBackup} from '../../utils/backupExport';
import {
  FIXED_BACKUP_DISPLAY_LOCATION,
  parseAndValidateBackupJson,
  type AppBackupPayload,
} from '../../utils/backupLogic';
import {formatHistoryDate} from '../../utils/historyLogic';
import {
  BACKUP_IMPORT_TOAST,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';

interface BackupManagerProps {
  onBackupRestored?: (restoredUsername: string | null) => void;
}

export const BackupManager: React.FC<BackupManagerProps> = ({onBackupRestored}) => {
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [shouldRemind, setShouldRemind] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<AppBackupPayload | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackNavigationLayer(pendingImport !== null, () => {
    if (!isImporting) setPendingImport(null);
  });

  const refreshStatus = async () => {
    try {
      const status = await getBackupReminderStatus();
      setLastBackupAt(status.lastBackupAt);
      setShouldRemind(status.shouldRemind);
    } catch {
      // Ignore read status error cleanly
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void refreshStatus();

    const handleDataUpdated = () => {
      void refreshStatus();
    };
    window.addEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    return () => {
      window.removeEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    };
  }, []);

  const handleExportBackup = async () => {
    if (isExporting) return;
    setErrorMessage('');
    setStatusMessage('');
    setIsExporting(true);
    try {
      const {payload, saved, toastMessage} = await exportAndSaveDeviceBackup();
      setLastBackupAt(payload.lastBackupAt);
      setShouldRemind(false);
      const contactsCount = payload.contacts?.length ?? 0;
      const summary = `${payload.products.length} products, ${payload.basalDoses.length} basal doses, ${contactsCount} contacts, ${payload.template ? '1 template' : 'no template'}, ${payload.history.length} history items`;
      setStatusMessage(
        saved.platform === 'native'
          ? `Backup saved to ${FIXED_BACKUP_DISPLAY_LOCATION} (${summary}). Reminder reset for 7 days.`
          : `Backup downloaded as ${saved.fileName} (${summary}). Reminder reset for 7 days.`
      );
      showSuccessToast(toastMessage);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to export backup file.';
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePickImportFile = () => {
    setErrorMessage('');
    setStatusMessage('');
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage('');
    setStatusMessage('');
    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupJson(text);
      if (!parsed.ok) {
        setErrorMessage(parsed.error);
        showErrorToast(parsed.error);
        return;
      }
      setPendingImport(parsed.payload);
    } catch {
      const message = 'Could not read the selected backup file.';
      setErrorMessage(message);
      showErrorToast(message);
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || isImporting) return;
    setErrorMessage('');
    setStatusMessage('');
    setIsImporting(true);
    try {
      const {restoredUsername} = await importAllAppData(pendingImport);
      const contactsCount = pendingImport.contacts?.length ?? 0;
      const countSummary = `${pendingImport.products.length} products, ${pendingImport.basalDoses.length} basal doses, ${contactsCount} contacts, ${pendingImport.template ? '1 template' : 'no template'}, and ${pendingImport.history.length} history items`;
      setPendingImport(null);
      await refreshStatus();
      onBackupRestored?.(restoredUsername);
      setStatusMessage(`Backup restored successfully (${countSummary}).`);
      showSuccessToast(BACKUP_IMPORT_TOAST);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to restore data from backup file.';
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <section
      aria-labelledby="backup-heading"
      className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
          <DatabaseBackup className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 id="backup-heading" className="font-display text-xl font-bold text-[#5C0A1E]">
            Full Device Backup &amp; Transfer
          </h2>
          <p className="text-xs sm:text-sm text-[#2B2118]/75">
            Export one file containing login account, products, basal doses, farmer contacts, A4
            template, and full history for mobile or PC transfer.
          </p>
        </div>
      </div>

      {!loadingStatus && (
        <div className="mt-3 space-y-1 text-xs font-medium text-[#2B2118]/75">
          <p data-testid="settings-last-backup-text">
            Last Backup:{' '}
            <span className="font-bold text-[#5C0A1E]">
              {lastBackupAt ? formatHistoryDate(lastBackupAt) : 'Not taken yet'}
            </span>
            {shouldRemind && ' · Reminder active (7+ days)'}
          </p>
          <p data-testid="settings-backup-location-text">
            Backup Location:{' '}
            <span className="font-semibold text-[#0B3D2E]">
              {FIXED_BACKUP_DISPLAY_LOCATION}
            </span>
          </p>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-4 py-3 text-sm text-[#5C0A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-4 py-3 text-sm text-[#0B3D2E]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => void handleFileChange(e)}
        aria-label="Select backup file to import"
        className="sr-only"
      />

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleExportBackup()}
          disabled={isExporting}
          className="inline-flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>{isExporting ? 'Exporting Backup...' : 'Export Backup'}</span>
        </button>

        <button
          type="button"
          onClick={handlePickImportFile}
          disabled={isImporting}
          className="inline-flex min-h-[46px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-[#5C0A1E]/40 bg-[#FFF8EC] px-5 py-2.5 text-sm font-semibold text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
        >
          <Upload className="h-4 w-4 shrink-0" />
          <span>{isImporting ? 'Restoring...' : 'Import Backup'}</span>
        </button>
      </div>

      {/* Overwrite Confirmation Prompt Before Import */}
      {pendingImport && (
        <div
          role="alertdialog"
          aria-labelledby="backup-import-confirm-title"
          className="mt-4 rounded-xl border-2 border-[#5C0A1E]/45 bg-[#FFF8EC] p-4"
        >
          <p id="backup-import-confirm-title" className="text-sm font-bold text-[#5C0A1E]">
            Overwrite current device data and restore this backup?
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#2B2118]/80">
            Backup taken: {formatHistoryDate(pendingImport.exportedAt)}. Contains:{' '}
            {pendingImport.products.length} products,{' '}
            {pendingImport.basalDoses.length} basal doses,{' '}
            {pendingImport.contacts ? `${pendingImport.contacts.length} contacts, ` : ''}
            {pendingImport.template ? '1 A4 template' : 'no template'},{' '}
            {pendingImport.history.length} history items
            {pendingImport.authAccount ? `, and account "${pendingImport.authAccount.username}"` : ''}.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleConfirmImport()}
              disabled={isImporting}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#5C0A1E] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90 disabled:opacity-50"
            >
              <span>{isImporting ? 'Restoring...' : 'Confirm Restore'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingImport(null)}
              disabled={isImporting}
              className="inline-flex min-h-[42px] items-center rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
