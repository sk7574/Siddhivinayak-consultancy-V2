import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Droplets,
  FileSpreadsheet,
  Layers,
  Loader2,
  Sprout,
  Upload,
  X,
} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import {
  DATA_UPDATED_EVENT,
  commitImportedCatalogItems,
  getAllBasalDoses,
  getAllProducts,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {downloadSampleProductCsv} from '../../utils/exportFile';
import {
  ALREADY_EXISTS_LABEL,
  FILE_READ_FAILED_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  MAX_IMPORT_FILE_SIZE_BYTES,
  NO_PRODUCTS_FOUND_MESSAGE,
  PRODUCT_IMPORT_BOXES,
  TOO_MANY_PRODUCTS_MESSAGE,
  annotateImportPreviewRows,
  buildProductImportPlan,
  decodeUtf8Bytes,
  detectImportFileKind,
  extractCleanImportFileName,
  filterCatalogRecordsForImportCategory,
  formatImportResultMessage,
  getProductImportAcceptValue,
  getProductImportBoxConfig,
  parseProductsFromCsv,
  parseProductsFromExcelBuffer,
  readFileAsBytesWithFallback,
  type DuplicateImportHandling,
  type ImportedProductPreviewRow,
  type ProductImportCategory,
} from '../../utils/productImportLogic';
import type {ProductRecord} from '../../utils/productLogic';
import {showErrorToast, showSuccessToast} from '../../utils/toast';

interface ActiveCsvPreview {
  category: ProductImportCategory;
  fileName: string;
  rows: ImportedProductPreviewRow[];
}

interface ProductImportManagerProps {
  onImportCompleted?: (result: {
    category: ProductImportCategory;
    message: string;
  }) => void;
}

const CATEGORY_ICONS: Record<ProductImportCategory, React.ComponentType<{className?: string}>> = {
  spray: Droplets,
  basal: Layers,
  drip: Sprout,
};

export const ProductImportManager: React.FC<ProductImportManagerProps> = ({
  onImportCompleted,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadCategoryRef = useRef<ProductImportCategory>('spray');
  const [preview, setPreview] = useState<ActiveCsvPreview | null>(null);
  const [existingCategoryItems, setExistingCategoryItems] = useState<ProductRecord[]>([]);
  const [duplicateHandling, setDuplicateHandling] = useState<DuplicateImportHandling>('skip');
  const [readingFile, setReadingFile] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [downloadingSample, setDownloadingSample] = useState<ProductImportCategory | null>(null);

  useBackNavigationLayer(preview !== null, () => {
    if (importing) return;
    setPreview(null);
    setStatusMessage('');
  });

  const refreshExistingCategoryItems = useCallback(async (category: ProductImportCategory) => {
    const [allProducts, allBasalDoses] = await Promise.all([
      getAllProducts(),
      getAllBasalDoses(),
    ]);
    return filterCatalogRecordsForImportCategory(category, allProducts, allBasalDoses);
  }, []);

  useEffect(() => {
    if (!preview) return;
    let active = true;
    const syncCatalog = () => {
      void refreshExistingCategoryItems(preview.category)
        .then((items) => {
          if (active) {
            setExistingCategoryItems(items);
          }
        })
        .catch(() => {
          // Keep current snapshot if background reload fails
        });
    };
    window.addEventListener(DATA_UPDATED_EVENT, syncCatalog);
    return () => {
      active = false;
      window.removeEventListener(DATA_UPDATED_EVENT, syncCatalog);
    };
  }, [preview, refreshExistingCategoryItems]);

  const annotatedPreviewRows = useMemo(
    () => (preview ? annotateImportPreviewRows(preview.rows, existingCategoryItems) : []),
    [preview, existingCategoryItems]
  );

  const duplicateCount = useMemo(
    () => annotatedPreviewRows.filter((row) => row.isDuplicate).length,
    [annotatedPreviewRows]
  );

  const importAcceptValue = useMemo(
    () => getProductImportAcceptValue(Capacitor.isNativePlatform()),
    []
  );

  const handleOpenFilePicker = (category: ProductImportCategory) => {
    if (importing || readingFile) return;
    activeUploadCategoryRef.current = category;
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

    const category = activeUploadCategoryRef.current;
    const displayFileName = extractCleanImportFileName(file.name, 'selected-file');
    setErrorMessage('');
    setStatusMessage('');

    if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
      inputEl.value = '';
      setPreview(null);
      setExistingCategoryItems([]);
      setErrorMessage(FILE_TOO_LARGE_MESSAGE);
      showErrorToast(FILE_TOO_LARGE_MESSAGE);
      return;
    }

    const likelyExcel = detectImportFileKind(displayFileName, file.type) === 'excel';
    if (likelyExcel) {
      setReadingFile(true);
    }

    try {
      const [bytes, existingForCategory] = await Promise.all([
        (async () => {
          if (likelyExcel) {
            // Yield a macrotask so React paints "Reading file..." before reading/parsing
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
          return readFileAsBytesWithFallback(file);
        })(),
        refreshExistingCategoryItems(category).catch(() => [] as ProductRecord[]),
      ]);

      // Re-check exact byte size after reading (Android content:// URIs may report size 0 beforehand)
      if (bytes.byteLength > MAX_IMPORT_FILE_SIZE_BYTES) {
        setPreview(null);
        setExistingCategoryItems([]);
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
        parsed = await parseProductsFromExcelBuffer(bytes);
      } else {
        const text = decodeUtf8Bytes(bytes);
        parsed = parseProductsFromCsv(text);
      }

      if (parsed.exceededMaxRows) {
        setPreview(null);
        setExistingCategoryItems([]);
        setErrorMessage(TOO_MANY_PRODUCTS_MESSAGE);
        showErrorToast(TOO_MANY_PRODUCTS_MESSAGE);
        return;
      }

      if (parsed.rows.length === 0) {
        setPreview(null);
        setExistingCategoryItems([]);
        setErrorMessage(NO_PRODUCTS_FOUND_MESSAGE);
        showErrorToast(NO_PRODUCTS_FOUND_MESSAGE);
        return;
      }

      setExistingCategoryItems(existingForCategory);
      setDuplicateHandling('skip');
      setPreview({
        category,
        fileName: displayFileName,
        rows: parsed.rows,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message === FILE_READ_FAILED_MESSAGE
          ? FILE_READ_FAILED_MESSAGE
          : NO_PRODUCTS_FOUND_MESSAGE;
      setPreview(null);
      setExistingCategoryItems([]);
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      inputEl.value = '';
      setReadingFile(false);
    }
  };

  const handleDownloadSample = async (category: ProductImportCategory) => {
    if (downloadingSample) return;
    const config = getProductImportBoxConfig(category);
    setErrorMessage('');
    setStatusMessage('');
    setDownloadingSample(category);

    try {
      const result = await downloadSampleProductCsv(
        config.sampleFileName,
        config.sampleCsvContent,
        config.boxTitle
      );

      if (result.outcome === 'cancelled') {
        return;
      }

      if (result.outcome === 'shared') {
        setStatusMessage(`Sample file ready to save or share (${result.fileName}).`);
        showSuccessToast('Sample file saved ✓');
      } else if (result.savedFolder) {
        setStatusMessage(`Sample file saved to ${result.savedFolder} folder (${result.fileName}).`);
        showSuccessToast('Sample file saved ✓');
      } else {
        setStatusMessage(`Sample file saved (${result.fileName}).`);
        showSuccessToast('Sample file saved ✓');
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : `Could not download ${config.sampleFileName}.`;
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setDownloadingSample(null);
    }
  };

  const handleRemovePreviewRow = (rowId: string) => {
    if (importing) return;
    setPreview((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        rows: prev.rows.filter((row) => row.id !== rowId),
      };
    });
    setStatusMessage('');
  };

  const handleCancelPreview = () => {
    if (importing) return;
    setPreview(null);
    setExistingCategoryItems([]);
    setDuplicateHandling('skip');
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.rows.length === 0 || importing) return;
    setErrorMessage('');
    setStatusMessage('');
    setImporting(true);

    try {
      const latestExisting = await refreshExistingCategoryItems(preview.category);
      const plan = buildProductImportPlan(
        preview.rows,
        latestExisting,
        preview.category,
        duplicateHandling
      );

      await commitImportedCatalogItems({
        storeKind: plan.storeKind,
        recordsToAdd: plan.recordsToAdd,
        recordsToUpdate: plan.recordsToUpdate,
      });

      const resultMessage = formatImportResultMessage(plan);
      const importedCategory = preview.category;
      setPreview(null);
      setExistingCategoryItems([]);
      setDuplicateHandling('skip');
      setStatusMessage(resultMessage);
      showSuccessToast(resultMessage);
      onImportCompleted?.({
        category: importedCategory,
        message: resultMessage,
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Failed to import products. Please try again.';
      setErrorMessage(message);
      showErrorToast(message);
    } finally {
      setImporting(false);
    }
  };

  const previewConfig = preview ? getProductImportBoxConfig(preview.category) : null;

  return (
    <section
      aria-labelledby="import-products-heading"
      data-testid="import-products-section"
      className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2
            id="import-products-heading"
            className="font-display text-xl font-bold text-[#5C0A1E]"
          >
            Import Products
          </h2>
          <p className="text-xs sm:text-sm text-[#2B2118]/75">
            Upload CSV or Excel (.xlsx, .xls) product lists for Spray, Basal Dose, or Drip, or download a sample format.
          </p>
        </div>
      </div>

      {/* Hidden CSV / Excel file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept={importAcceptValue}
        onChange={(e) => void handleFileSelected(e)}
        aria-label="Select CSV or Excel product file to import"
        data-testid="product-import-file-input"
        className="sr-only"
      />

      {readingFile && (
        <div
          role="status"
          data-testid="product-import-reading"
          className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-3 text-sm font-medium text-[#5C0A1E]"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <span>Reading file...</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="product-import-error"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-4 py-3 text-sm text-[#5C0A1E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          data-testid="product-import-status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-4 py-3 text-sm text-[#0B3D2E]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {preview && previewConfig ? (
        <div
          role="region"
          aria-labelledby="import-preview-heading"
          data-testid="product-import-preview"
          className="mt-4 rounded-xl border border-[#C9A227]/70 bg-[#FFF8EC]/60 p-4"
        >
          <div className="space-y-1">
            <h3
              id="import-preview-heading"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              {previewConfig.previewHeading}
            </h3>
            <p
              data-testid="import-preview-dose-basis"
              className="text-xs font-normal text-[#2B2118]/75"
            >
              {previewConfig.doseBasisLabel}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-[#0B3D2E]">
              <span data-testid="import-preview-count">
                {annotatedPreviewRows.length}{' '}
                {annotatedPreviewRows.length === 1 ? 'product' : 'products'} found
              </span>
              {duplicateCount > 0 && (
                <span
                  data-testid="import-preview-duplicate-count"
                  className="font-medium text-[#5C0A1E]"
                >
                  {' '}
                  · {duplicateCount} already {duplicateCount === 1 ? 'exists' : 'exist'}
                </span>
              )}
              <span className="font-normal text-[#2B2118]/70"> · {preview.fileName}</span>
            </p>
          </div>

          {annotatedPreviewRows.length === 0 ? (
            <div className="mt-3 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-5 text-center text-sm text-[#2B2118]/75">
              All rows were removed. Click Cancel to choose another CSV or Excel file.
            </div>
          ) : (
            <div className="mt-3 overflow-hidden rounded-xl border border-[#E8D5A3] bg-[#FFFFFF]">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-b border-[#E8D5A3] bg-[#FFF8EC] px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-[#5C0A1E]">
                <span>Name</span>
                <span className="w-16 text-right">Dose</span>
                <span className="w-12 text-center">Unit</span>
                <span className="w-8 text-right">
                  <span className="sr-only">Remove</span>
                </span>
              </div>
              <ul
                data-testid="import-preview-list"
                className="max-h-72 divide-y divide-[#E8D5A3]/60 overflow-y-auto"
              >
                {annotatedPreviewRows.map((row) => (
                  <li
                    key={row.id}
                    data-testid="import-preview-row"
                    className={`grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 px-3 py-2.5 text-xs sm:text-sm text-[#2B2118] ${
                      row.isDuplicate ? 'bg-[#FFF8EC]/65' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block break-words font-semibold leading-snug">
                        {row.name}
                      </span>
                      {row.isDuplicate && (
                        <span
                          data-testid="import-preview-duplicate-label"
                          className="mt-0.5 inline-block rounded border border-[#C9A227]/70 bg-[#FFF8EC] px-1.5 py-0.5 text-[10px] font-bold text-[#5C0A1E]"
                        >
                          {ALREADY_EXISTS_LABEL}
                        </span>
                      )}
                    </div>
                    <span className="w-16 text-right font-bold tabular-nums text-[#5C0A1E]">
                      {row.dose || '—'}
                    </span>
                    <span className="w-12 text-center font-medium text-[#0B3D2E]">
                      {row.unit || '—'}
                    </span>
                    <button
                      type="button"
                      disabled={importing}
                      onClick={() => handleRemovePreviewRow(row.id)}
                      aria-label={`Remove ${row.name}`}
                      title={`Remove ${row.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#5C0A1E]/20 bg-[#FFF8EC] text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC] disabled:opacity-45"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {annotatedPreviewRows.length > 0 && (
            <fieldset
              data-testid="import-duplicate-options"
              className="mt-3 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] p-3"
            >
              <legend className="px-1 text-xs font-bold uppercase tracking-wide text-[#5C0A1E]">
                If product already exists
              </legend>
              <div className="mt-1 space-y-2">
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs sm:text-sm font-medium text-[#2B2118]">
                  <input
                    type="radio"
                    name="duplicate-handling"
                    value="skip"
                    data-testid="duplicate-option-skip"
                    checked={duplicateHandling === 'skip'}
                    disabled={importing}
                    onChange={() => setDuplicateHandling('skip')}
                    className="h-4 w-4 accent-[#5C0A1E]"
                  />
                  <span>Skip existing products</span>
                </label>
                <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-xs sm:text-sm font-medium text-[#2B2118]">
                  <input
                    type="radio"
                    name="duplicate-handling"
                    value="update"
                    data-testid="duplicate-option-update"
                    checked={duplicateHandling === 'update'}
                    disabled={importing}
                    onChange={() => setDuplicateHandling('update')}
                    className="h-4 w-4 accent-[#0B3D2E]"
                  />
                  <span>Update dose and unit of existing products</span>
                </label>
              </div>
            </fieldset>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              data-testid="import-preview-cancel-button"
              onClick={handleCancelPreview}
              disabled={importing}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-5 py-2 text-sm font-semibold text-[#2B2118] transition-colors hover:border-[#5C0A1E]/40 disabled:opacity-45"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="import-preview-confirm-button"
              onClick={() => void handleConfirmImport()}
              disabled={annotatedPreviewRows.length === 0 || importing}
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-xl bg-[#0B3D2E] px-5 py-2 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {importing ? 'Importing...' : 'Import'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {PRODUCT_IMPORT_BOXES.map((box) => {
            const Icon = CATEGORY_ICONS[box.category];
            const isSpray = box.category === 'spray';
            const iconWrapClass = isSpray
              ? 'bg-[#5C0A1E]/10 text-[#5C0A1E]'
              : 'bg-[#0B3D2E]/10 text-[#0B3D2E]';
            const titleClass = isSpray ? 'text-[#5C0A1E]' : 'text-[#0B3D2E]';
            const isDownloading = downloadingSample === box.category;

            return (
              <div
                key={box.category}
                data-testid={`import-box-${box.category}`}
                className="rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-4"
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconWrapClass}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className={`font-display text-base font-bold ${titleClass}`}>
                      {box.boxTitle}
                    </h3>
                    <p
                      data-testid={`import-box-helper-${box.category}`}
                      className="text-xs font-normal text-[#2B2118]/75"
                    >
                      {box.importBoxHelperText}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid={`import-file-button-${box.category}`}
                    onClick={() => handleOpenFilePicker(box.category)}
                    disabled={readingFile || importing}
                    className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4 shrink-0" />
                    <span>Import File</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`sample-file-button-${box.category}`}
                    onClick={() => void handleDownloadSample(box.category)}
                    disabled={isDownloading || readingFile}
                    className="inline-flex min-h-[42px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B3D2E] transition-colors hover:border-[#0B3D2E]/50 hover:bg-[#0B3D2E]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>{isDownloading ? 'Saving...' : 'Sample File'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
