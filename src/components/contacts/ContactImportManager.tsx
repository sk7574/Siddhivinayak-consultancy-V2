import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Contact,
  Download,
  Loader2,
  Upload,
} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import {
  DATA_UPDATED_EVENT,
  commitImportedContacts,
  getAllContacts,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  CONTACT_SAMPLE_CSV_CONTENT,
  CONTACT_SAMPLE_FILE_NAME,
  INVALID_CONTACT_COLUMNS_MESSAGE,
  NO_CONTACTS_FOUND_MESSAGE,
  TOO_MANY_CONTACTS_MESSAGE,
  evaluateContactImportRows,
  formatContactImportSuccessMessage,
  parseContactsFromCsv,
  parseContactsFromExcelBuffer,
  type ContactImportRawRow,
  type ContactRecord,
} from '../../utils/contactLogic';
import {downloadSampleProductCsv} from '../../utils/exportFile';
import {
  FILE_READ_FAILED_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  MAX_IMPORT_FILE_SIZE_BYTES,
  decodeUtf8Bytes,
  detectImportFileKind,
  extractCleanImportFileName,
  getProductImportAcceptValue,
  readFileAsBytesWithFallback,
} from '../../utils/productImportLogic';
import {showErrorToast, showSuccessToast} from '../../utils/toast';

interface ActiveContactImportPreview {
  fileName: string;
  rows: ContactImportRawRow[];
}

export const ContactImportManager: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ActiveContactImportPreview | null>(null);
  const [existingContacts, setExistingContacts] = useState<ContactRecord[]>([]);
  const [readingFile, setReadingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useBackNavigationLayer(preview !== null, () => {
    if (importing) return;
    setPreview(null);
    setExistingContacts([]);
    setStatusMessage('');
  });

  useEffect(() => {
    if (!preview) return;
    let active = true;
    const syncContacts = () => {
      void getAllContacts()
        .then((items) => {
          if (active) {
            setExistingContacts(items);
          }
        })
        .catch(() => {
          // Keep current snapshot if background reload fails
        });
    };
    window.addEventListener(DATA_UPDATED_EVENT, syncContacts);
    return () => {
      active = false;
      window.removeEventListener(DATA_UPDATED_EVENT, syncContacts);
    };
  }, [preview]);

  const evaluation = useMemo(
    () => (preview ? evaluateContactImportRows(preview.rows, existingContacts) : null),
    [preview, existingContacts]
  );

  const importAcceptValue = useMemo(
    () => getProductImportAcceptValue(Capacitor.isNativePlatform()),
    []
  );

  const handleOpenFilePicker = () => {
    if (importing || readingFile) return;
    setErrorMessage('');
    setStatusMessage('');
    try {
      const input = fileInputRef.current;
      if (!input) {
        throw new Error('File picker is not ready. Please try again.');
      }
      input.value = '';
      input.click();
    } catch {
      const message = 'Unable to open the file picker on this device. Please try again.';
      setErrorMessage(message);
      showErrorToast(message);
    }
  };

  const handleFilePickerCancelled = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setReadingFile(false);
  }, []);

  useEffect(() => {
    const input = fileInputRef.current;
    if (!input) return;
    input.addEventListener('cancel', handleFilePickerCancelled);
    return () => {
      input.removeEventListener('cancel', handleFilePickerCancelled);
    };
  }, [handleFilePickerCancelled]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = e.target.files?.[0];
    if (!file) {
      inputEl.value = '';
      return;
    }

    const displayFileName = extractCleanImportFileName(file.name, 'contacts-file');
    setErrorMessage('');
    setStatusMessage('');

    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      inputEl.value = '';
      setPreview(null);
      setExistingContacts([]);
      setErrorMessage(FILE_TOO_LARGE_MESSAGE);
      showErrorToast(FILE_TOO_LARGE_MESSAGE);
      return;
    }

    const likelyExcel = detectImportFileKind(displayFileName, file.type) === 'excel';
    if (likelyExcel) {
      setReadingFile(true);
    }

    try {
      const [bytes, latestContacts] = await Promise.all([
        (async () => {
          if (likelyExcel) {
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
          return readFileAsBytesWithFallback(file);
        })(),
        getAllContacts().catch(() => [] as ContactRecord[]),
      ]);

      if (bytes.byteLength > MAX_IMPORT_FILE_SIZE_BYTES) {
        setPreview(null);
        setExistingContacts([]);
        setErrorMessage(FILE_TOO_LARGE_MESSAGE);
        showErrorToast(FILE_TOO_LARGE_MESSAGE);
        return;
      }

      const detectedKind = detectImportFileKind(displayFileName, file.type, bytes);
      let parsed;
      if (detectedKind === 'excel') {
        if (!likelyExcel) {
          setReadingFile(true);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
        parsed = await parseContactsFromExcelBuffer(bytes);
      } else {
        const text = decodeUtf8Bytes(bytes);
        parsed = parseContactsFromCsv(text);
      }

      if (parsed.exceededMaxRows) {
        setPreview(null);
        setExistingContacts([]);
        setErrorMessage(TOO_MANY_CONTACTS_MESSAGE);
        showErrorToast(TOO_MANY_CONTACTS_MESSAGE);
        return;
      }

      if (!parsed.hasValidStructure) {
        setPreview(null);
        setExistingContacts([]);
        setErrorMessage(INVALID_CONTACT_COLUMNS_MESSAGE);
        showErrorToast(INVALID_CONTACT_COLUMNS_MESSAGE);
        return;
      }

      if (parsed.rows.length === 0) {
        setPreview(null);
        setExistingContacts([]);
        setErrorMessage(NO_CONTACTS_FOUND_MESSAGE);
        showErrorToast(NO_CONTACTS_FOUND_MESSAGE);
        return;
      }

      setExistingContacts(latestContacts);
      setPreview({
        fileName: displayFileName,
        rows: parsed.rows,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message === FILE_READ_FAILED_MESSAGE
          ? FILE_READ_FAILED_MESSAGE
          : NO_CONTACTS_FOUND_MESSAGE;
      setPreview(null);
      setExistingContacts([]);
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      inputEl.value = '';
      setReadingFile(false);
    }
  };

  const handleDownloadSample = async () => {
    if (downloadingSample) return;
    setErrorMessage('');
    setStatusMessage('');
    setDownloadingSample(true);

    try {
      const result = await downloadSampleProductCsv(
        CONTACT_SAMPLE_FILE_NAME,
        CONTACT_SAMPLE_CSV_CONTENT,
        'Contact Import'
      );

      if (result.outcome === 'cancelled') {
        return;
      }

      if (result.outcome === 'shared') {
        setStatusMessage(`Sample CSV ready to save or share (${result.fileName}).`);
        showSuccessToast('Sample CSV saved ✓');
      } else if (result.savedFolder) {
        setStatusMessage(`Sample CSV saved to ${result.savedFolder} folder (${result.fileName}).`);
        showSuccessToast('Sample CSV saved ✓');
      } else {
        setStatusMessage(`Sample CSV saved (${result.fileName}).`);
        showSuccessToast('Sample CSV saved ✓');
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : `Could not download ${CONTACT_SAMPLE_FILE_NAME}.`;
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleCancelPreview = () => {
    if (importing) return;
    setPreview(null);
    setExistingContacts([]);
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleConfirmImport = async () => {
    if (!preview || importing) return;
    setErrorMessage('');
    setStatusMessage('');
    setImporting(true);

    try {
      const latestContacts = await getAllContacts();
      const latestEval = evaluateContactImportRows(preview.rows, latestContacts);

      if (latestEval.validCount === 0) {
        setExistingContacts(latestContacts);
        const msg = 'No valid new contacts to import. Please check the highlighted rows.';
        setErrorMessage(msg);
        showErrorToast(msg);
        return;
      }

      await commitImportedContacts(latestEval.recordsToSave);
      const message = formatContactImportSuccessMessage(latestEval);

      setPreview(null);
      setExistingContacts([]);
      setStatusMessage(message);
      showSuccessToast(message);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to import contacts. Please try again.';
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <section
      aria-labelledby="contact-import-heading"
      data-testid="contact-import-section"
      className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
          <Contact className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2
            id="contact-import-heading"
            className="font-display text-xl font-bold text-[#5C0A1E]"
          >
            Contact Import
          </h2>
          <p className="text-xs sm:text-sm text-[#2B2118]/75">
            Upload a CSV or Excel (.xlsx, .xls) file with Farmer Name and Mobile Number columns, or download a sample CSV.
          </p>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={importAcceptValue}
        onChange={(e) => void handleFileSelected(e)}
        aria-label="Select CSV or Excel contact file to import"
        data-testid="contact-import-file-input"
        className="sr-only"
      />

      {readingFile && (
        <div
          role="status"
          data-testid="contact-import-reading"
          className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-3 text-sm font-medium text-[#5C0A1E]"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>Reading file...</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="contact-import-error"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-4 py-3 text-sm text-[#5C0A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          data-testid="contact-import-status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-4 py-3 text-sm text-[#0B3D2E]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {preview && evaluation ? (
        <div
          role="region"
          aria-labelledby="contact-import-preview-heading"
          data-testid="contact-import-preview"
          className="mt-4 rounded-xl border border-[#C9A227]/70 bg-[#FFF8EC]/60 p-4"
        >
          <div className="space-y-1.5">
            <h3
              id="contact-import-preview-heading"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Preview Farmer Contacts
            </h3>
            <p className="text-xs text-[#2B2118]/75">
              File: <span className="font-semibold text-[#2B2118]">{preview.fileName}</span>
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
              <span
                data-testid="contact-preview-total-count"
                className="rounded-lg border border-[#E8D5A3] bg-[#FFFFFF] px-2.5 py-1 text-[#2B2118]"
              >
                Total: {evaluation.totalCount}
              </span>
              <span
                data-testid="contact-preview-valid-count"
                className="rounded-lg border border-[#0B3D2E]/30 bg-[#0B3D2E]/10 px-2.5 py-1 text-[#0B3D2E]"
              >
                Valid: {evaluation.validCount}
              </span>
              <span
                data-testid="contact-preview-duplicate-count"
                className="rounded-lg border border-[#C9A227] bg-[#FFF8EC] px-2.5 py-1 text-[#7A5C08]"
              >
                Duplicate: {evaluation.duplicateCount}
              </span>
              <span
                data-testid="contact-preview-invalid-count"
                className="rounded-lg border border-[#5C0A1E]/30 bg-[#5C0A1E]/10 px-2.5 py-1 text-[#5C0A1E]"
              >
                Invalid: {evaluation.invalidCount}
              </span>
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-xl border border-[#E8D5A3] bg-[#FFFFFF]">
            <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-[#E8D5A3] bg-[#FFF8EC] px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#5C0A1E]">
              <span>Farmer Name</span>
              <span className="w-28 text-left">Mobile Number</span>
              <span className="w-20 text-right">Status</span>
            </div>
            <ul
              data-testid="contact-preview-list"
              className="max-h-72 divide-y divide-[#E8D5A3]/60 overflow-y-auto"
            >
              {evaluation.rows.map((row) => {
                const statusBadgeClass =
                  row.status === 'valid'
                    ? 'border-[#0B3D2E]/30 bg-[#0B3D2E]/10 text-[#0B3D2E]'
                    : row.status === 'duplicate'
                      ? 'border-[#C9A227] bg-[#FFF8EC] text-[#7A5C08]'
                      : 'border-[#5C0A1E]/30 bg-[#5C0A1E]/10 text-[#5C0A1E]';

                const statusLabel =
                  row.status === 'valid'
                    ? 'Valid'
                    : row.status === 'duplicate'
                      ? 'Duplicate'
                      : 'Invalid';

                return (
                  <li
                    key={row.id}
                    data-testid="contact-preview-row"
                    data-status={row.status}
                    className={`px-3 py-2.5 text-xs sm:text-sm text-[#2B2118] ${
                      row.status !== 'valid' ? 'bg-[#FFF8EC]/55' : ''
                    }`}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                      <span className="min-w-0 break-words font-semibold leading-snug">
                        {row.name || (
                          <span className="italic font-normal text-[#5C0A1E]">Missing name</span>
                        )}
                      </span>
                      <span className="w-28 font-medium tabular-nums text-[#0B3D2E] break-all">
                        {row.mobile || row.rawMobile || '—'}
                      </span>
                      <span className="w-20 text-right">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass}`}
                        >
                          {statusLabel}
                        </span>
                      </span>
                    </div>
                    {row.status !== 'valid' && (
                      <p className="mt-1 text-[11px] font-medium text-[#5C0A1E]/85">
                        {row.reason} (will be skipped)
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <p className="mt-2.5 text-xs text-[#2B2118]/75">
            Only valid new contacts will be saved. Duplicate and invalid rows are skipped automatically.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              data-testid="contact-preview-cancel-button"
              onClick={handleCancelPreview}
              disabled={importing}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-5 py-2 text-sm font-semibold text-[#2B2118] transition-colors hover:border-[#5C0A1E]/40 disabled:opacity-45"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="contact-preview-confirm-button"
              onClick={() => void handleConfirmImport()}
              disabled={evaluation.validCount === 0 || importing}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl bg-[#0B3D2E] px-5 py-2 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {importing
                ? 'Saving Contacts...'
                : `Import ${evaluation.validCount} Valid ${evaluation.validCount === 1 ? 'Contact' : 'Contacts'}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-4">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-[#0B3D2E]">
              Farmer Contact List
            </h3>
            <p className="text-xs text-[#2B2118]/75">
              Accepted headers: Farmer Name (or Name / Naam) and Mobile Number (or Mobile / Phone / Number).
            </p>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="contact-import-file-button"
              onClick={handleOpenFilePicker}
              disabled={readingFile || importing}
              className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Import CSV / Excel</span>
            </button>

            <button
              type="button"
              data-testid="contact-sample-csv-button"
              onClick={() => void handleDownloadSample()}
              disabled={downloadingSample || readingFile}
              className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B3D2E] transition-colors hover:border-[#0B3D2E]/50 hover:bg-[#0B3D2E]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>{downloadingSample ? 'Saving...' : 'Download Sample CSV'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
