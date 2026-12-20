import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Share2,
  SlidersHorizontal,
  Trash2,
  Type,
} from 'lucide-react';
import {
  addHistoryEntry,
  getScheduleSliderSettings,
  getTemplateImage,
  setScheduleFontPercent,
  touchCatalogItemsLastUsed,
  updateTemplateHeaderTopPercent,
} from '../../db/storage';
import {renderScheduleToA4Canvas} from '../../utils/a4CanvasRenderer';
import {A4_HEIGHT, A4_WIDTH, type A4LayoutPlan} from '../../utils/a4LayoutEngine';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {normalizeHistoryFarmerName} from '../../utils/historyLogic';
import {DoseWarningDialog} from './DoseWarningDialog';
import {
  buildHistoryCategoryMetadata,
  collectUsedCatalogIds,
  commitCurrentCategoryToDraft,
  getDateBlockChannelItems,
  getEffectiveCategorySections,
  getFirstScheduleDateAcrossDraft,
  getScheduleCategoryLabel,
  getScheduleZeroOrEmptyDoseIssues,
  type ScheduleCategory,
  type ScheduleDoseIssue,
  type ScheduleDraft,
} from '../../utils/scheduleLogic';
import {isShareCancelledError, shareOrDownloadFile} from '../../utils/exportFile';
import {
  SCHEDULE_SHARE_TOAST,
  formatDownloadToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';
import {
  blobToDataUrl,
  buildA4PreviewRenderKey,
  buildScheduleExportTitle,
  buildScheduleImageFilename,
  canvasToPngBlob,
  formatByteSize,
  generateThumbnailDataUrl,
  getA4ShareButtonState,
} from '../../utils/shareImage';
import {
  clampHeaderTopPercent,
  clampScheduleFontPercent,
  DEFAULT_HEADER_TOP_PERCENT,
  DEFAULT_SCHEDULE_FONT_PERCENT,
  MAX_HEADER_TOP_PERCENT,
  MAX_SCHEDULE_FONT_PERCENT,
  MIN_HEADER_TOP_PERCENT,
  MIN_SCHEDULE_FONT_PERCENT,
  type TemplateRecord,
} from '../../utils/templateLogic';

interface ScheduleA4PreviewProps {
  draft: ScheduleDraft;
  onBackToEdit: () => void;
  onCommitCurrentCategory?: () => ScheduleDraft;
  onDeleteSection?: (category: ScheduleCategory) => void;
}

interface PreparedA4Image {
  file: File;
  blob: Blob;
  fileName: string;
  exportTitle: string;
  renderKey: string;
}

export const ScheduleA4Preview: React.FC<ScheduleA4PreviewProps> = ({
  draft,
  onBackToEdit,
  onCommitCurrentCategory,
  onDeleteSection,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const preparedRenderKeyRef = useRef<string | null>(null);
  const [template, setTemplate] = useState<TemplateRecord | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [topPercent, setTopPercent] = useState<number>(DEFAULT_HEADER_TOP_PERCENT);
  const [fontPercent, setFontPercent] = useState<number>(DEFAULT_SCHEDULE_FONT_PERCENT);
  const [startLocked, setStartLocked] = useState<boolean>(false);
  const [fontLocked, setFontLocked] = useState<boolean>(false);
  const [layoutPlan, setLayoutPlan] = useState<A4LayoutPlan | null>(null);
  const [preparedImage, setPreparedImage] = useState<PreparedA4Image | null>(null);
  const [isPreparingImage, setIsPreparingImage] = useState<boolean>(false);
  const [renderError, setRenderError] = useState('');
  const [actionStatus, setActionStatus] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [pendingDeleteSection, setPendingDeleteSection] = useState<ScheduleCategory | null>(null);
  const [doseWarnings, setDoseWarnings] = useState<ScheduleDoseIssue[]>([]);

  useBackNavigationLayer(pendingDeleteSection !== null, () => setPendingDeleteSection(null));
  useBackNavigationLayer(doseWarnings.length > 0, () => setDoseWarnings([]));

  const previewDraft = useMemo(() => commitCurrentCategoryToDraft(draft), [draft]);
  const orderedSections = useMemo(
    () => getEffectiveCategorySections(previewDraft),
    [previewDraft]
  );
  const renderKey = useMemo(
    () => buildA4PreviewRenderKey(previewDraft, template, topPercent, fontPercent),
    [previewDraft, template, topPercent, fontPercent]
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [storedTemplate, settings] = await Promise.all([
          getTemplateImage(),
          getScheduleSliderSettings(),
        ]);
        if (active) {
          setTemplate(storedTemplate);
          setTopPercent(clampHeaderTopPercent(settings.startPositionPercent));
          setStartLocked(settings.startPositionLocked);
          setFontPercent(clampScheduleFontPercent(settings.fontPercent));
          setFontLocked(settings.fontLocked);
        }
      } catch {
        if (active) {
          setRenderError('Unable to read saved schedule settings.');
        }
      } finally {
        if (active) {
          setLoadingSettings(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loadingSettings) return;
    if (preparedRenderKeyRef.current === renderKey) {
      return;
    }
    let cancelled = false;
    preparedRenderKeyRef.current = null;
    setPreparedImage(null);
    setIsPreparingImage(true);

    const drawAndPrepare = async () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        if (!cancelled) setIsPreparingImage(false);
        return;
      }
      try {
        setRenderError('');
        const plan = await renderScheduleToA4Canvas(
          canvas,
          previewDraft,
          template,
          topPercent,
          fontPercent
        );
        if (cancelled) return;
        setLayoutPlan(plan);

        if (!plan.fitsWithinPage) {
          setPreparedImage(null);
          return;
        }

        const blob = await canvasToPngBlob(canvas);
        if (cancelled) return;
        const firstScheduleDate = getFirstScheduleDateAcrossDraft(previewDraft);
        const exportTitle = buildScheduleExportTitle(previewDraft.farmerName, firstScheduleDate);
        const fileName = buildScheduleImageFilename(previewDraft.farmerName, firstScheduleDate);
        const file = new File([blob], fileName, {type: 'image/png'});
        preparedRenderKeyRef.current = renderKey;
        setPreparedImage({file, blob, fileName, exportTitle, renderKey});
      } catch (err) {
        if (!cancelled) {
          setPreparedImage(null);
          setRenderError(
            err instanceof Error ? err.message : 'Could not render A4 schedule preview.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsPreparingImage(false);
        }
      }
    };
    void drawAndPrepare();
    return () => {
      cancelled = true;
    };
  }, [renderKey, previewDraft, template, topPercent, fontPercent, loadingSettings]);

  const handleSliderChange = async (value: number) => {
    if (startLocked) return;
    const clamped = clampHeaderTopPercent(value);
    setTopPercent(clamped);
    try {
      const updated = await updateTemplateHeaderTopPercent(clamped);
      if (updated) {
        setTemplate(updated);
      }
    } catch {
      // Keep preview responsive
    }
  };

  const handleFontSliderChange = async (value: number) => {
    if (fontLocked) return;
    const clamped = clampScheduleFontPercent(value);
    setFontPercent(clamped);
    try {
      await setScheduleFontPercent(clamped);
    } catch {
      // Keep preview responsive
    }
  };

  const canExport = Boolean(layoutPlan && layoutPlan.fitsWithinPage && !isExporting);
  const shareButtonState = getA4ShareButtonState({
    loadingSettings,
    isPreparingImage,
    isExporting,
    hasPreparedImage: preparedImage !== null && preparedImage.renderKey === renderKey,
    hasLayoutPlan: layoutPlan !== null,
    fitsWithinPage: Boolean(layoutPlan?.fitsWithinPage),
    hasRenderError: renderError.length > 0,
  });

  const exportPngFile = async (
    activeDraft: ScheduleDraft
  ): Promise<{
    file: File;
    blob: Blob;
    canvas: HTMLCanvasElement;
  } | null> => {
    const canvas = canvasRef.current;
    if (!canvas) {
      setRenderError('A4 preview is not ready yet.');
      return null;
    }
    // Uses the exact live A4 canvas rendered at selected fontPercent (zero resizing/shrinking)
    const blob = await canvasToPngBlob(canvas);
    const firstScheduleDate = getFirstScheduleDateAcrossDraft(activeDraft);
    const filename = buildScheduleImageFilename(activeDraft.farmerName, firstScheduleDate);
    const file = new File([blob], filename, {type: 'image/png'});
    return {file, blob, canvas};
  };

  const archiveToHistory = async (
    activeDraft: ScheduleDraft,
    blob: Blob,
    canvas: HTMLCanvasElement | null,
    fileName: string,
    actionType: 'shared' | 'downloaded',
    precomputedThumbnailDataUrl?: string
  ) => {
    const [imageDataUrl, thumbnailDataUrl] = await Promise.all([
      blobToDataUrl(blob),
      Promise.resolve(
        precomputedThumbnailDataUrl ??
          (canvas ? generateThumbnailDataUrl(canvas) : blobToDataUrl(blob))
      ),
    ]);
    const meta = buildHistoryCategoryMetadata(activeDraft);

    await addHistoryEntry({
      farmerName: normalizeHistoryFarmerName(activeDraft.farmerName),
      sharedAt: Date.now(),
      actionType,
      fileName,
      imageDataUrl,
      thumbnailDataUrl,
      imageWidth: A4_WIDTH,
      imageHeight: A4_HEIGHT,
      dateCount: meta.totalDateCount,
      category: meta.primaryCategory,
      categories: meta.categories,
      scheduleDates: meta.scheduleDates,
      categoryDates: meta.categoryDates,
    });

    const usedCatalog = collectUsedCatalogIds(activeDraft);
    await touchCatalogItemsLastUsed(usedCatalog.productIds, usedCatalog.basalIds);
  };

  const handleShareImage = async () => {
    const doseIssues = getScheduleZeroOrEmptyDoseIssues(previewDraft, {scope: 'all'});
    if (doseIssues.length > 0) {
      setDoseWarnings(doseIssues);
      return;
    }
    if (shareButtonState.disabled || !preparedImage) return;

    const readyImage = preparedImage;
    const canvas = canvasRef.current;
    const sizeLabel = formatByteSize(readyImage.blob.size);

    setRenderError('');
    setActionStatus('');
    setIsExporting(true);
    try {
      // Call share immediately with the pre-generated file before any async work or draft state mutations
      let fallbackMessageShown = '';
      const {outcome, shareChannel, fallbackNotice} = await shareOrDownloadFile(
        readyImage.fileName,
        readyImage.file,
        'image/png',
        {
          mode: 'share',
          title: readyImage.exportTitle,
          text: readyImage.exportTitle,
          whatsappMobile: previewDraft.selectedContactMobile,
          onDirectWhatsAppFallback: ({reason, message}) => {
            if (reason === 'whatsapp_not_installed') {
              fallbackMessageShown = message;
              setActionStatus(message);
              showErrorToast(message);
            }
          },
        }
      );
      if (outcome === 'cancelled') {
        return;
      }
      if (outcome === 'shared' || outcome === 'downloaded-fallback') {
        const thumbnailDataUrl = canvas ? generateThumbnailDataUrl(canvas) : undefined;
        const committedDraft = onCommitCurrentCategory ? onCommitCurrentCategory() : previewDraft;
        await archiveToHistory(
          committedDraft,
          readyImage.blob,
          canvas,
          readyImage.fileName,
          'shared',
          thumbnailDataUrl
        );
        if (outcome === 'shared') {
          if (shareChannel === 'whatsapp-direct') {
            setActionStatus(
              `Opened WhatsApp chat for ${previewDraft.selectedContactMobile} with A4 schedule image (${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
            );
          } else if (fallbackNotice || fallbackMessageShown) {
            setActionStatus(
              `${fallbackNotice ?? fallbackMessageShown} Shared A4 schedule image (${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
            );
          } else {
            setActionStatus(
              `Shared A4 schedule image (${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
            );
          }
        } else {
          setActionStatus(
            `Direct share sheet is unavailable on this browser. Downloaded A4 image (${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
          );
        }
        showSuccessToast(SCHEDULE_SHARE_TOAST);
      }
    } catch (err) {
      if (isShareCancelledError(err)) {
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Could not share the A4 schedule image.';
      setRenderError(msg);
      showErrorToast(msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadImage = async () => {
    const doseIssues = getScheduleZeroOrEmptyDoseIssues(previewDraft, {scope: 'all'});
    if (doseIssues.length > 0) {
      setDoseWarnings(doseIssues);
      return;
    }
    if (!canExport) return;
    setRenderError('');
    setActionStatus('');
    setIsExporting(true);
    try {
      const committedDraft = onCommitCurrentCategory ? onCommitCurrentCategory() : previewDraft;
      const result = await exportPngFile(committedDraft);
      if (!result) return;
      const sizeLabel = formatByteSize(result.blob.size);
      const firstScheduleDate = getFirstScheduleDateAcrossDraft(committedDraft);
      const exportTitle = buildScheduleExportTitle(committedDraft.farmerName, firstScheduleDate);
      const {outcome, savedFolder} = await shareOrDownloadFile(
        result.file.name,
        result.file,
        'image/png',
        {
          mode: 'download',
          title: exportTitle,
          text: exportTitle,
        }
      );
      if (outcome === 'cancelled') {
        return;
      }
      await archiveToHistory(committedDraft, result.blob, result.canvas, result.file.name, 'downloaded');
      if (savedFolder) {
        setActionStatus(
          `Image saved to ${savedFolder} folder (${result.file.name} · ${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
        );
        showSuccessToast(`Image saved to ${savedFolder} ✓`);
      } else {
        setActionStatus(
          `Downloaded high-resolution A4 image (${A4_WIDTH} × ${A4_HEIGHT} px · ${sizeLabel}) and saved to History.`
        );
        showSuccessToast(formatDownloadToast(result.file.name));
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not download the A4 schedule image.';
      setRenderError(msg);
      showErrorToast(msg);
    } finally {
      setIsExporting(false);
    }
  };

  const confirmDeleteSection = () => {
    if (!pendingDeleteSection) return;
    const deletedCat = pendingDeleteSection;
    const remainingCount = orderedSections.filter((s) => s.category !== deletedCat).length;
    setPendingDeleteSection(null);
    onDeleteSection?.(deletedCat);
    if (remainingCount === 0) {
      onBackToEdit();
    }
  };

  const isOverflowing = Boolean(layoutPlan && !layoutPlan.fitsWithinPage);

  return (
    <div className="space-y-3">
      {/* Controls & Calibration Header */}
      <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToEdit}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2 text-sm font-semibold text-[#5C0A1E] hover:border-[#5C0A1E]/50"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Back to Edit</span>
          </button>

          <div className="text-right">
            <h2 className="font-display text-lg font-bold text-[#5C0A1E]">A4 Schedule Preview</h2>
            <p className="text-xs text-[#2B2118]/75">
              Exact A4 portrait ({A4_WIDTH} × {A4_HEIGHT} px · 300 DPI)
            </p>
          </div>
        </div>

        {/* Share & Download Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="share-schedule-image-button"
            onClick={() => void handleShareImage()}
            disabled={shareButtonState.disabled}
            className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>{shareButtonState.label}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadImage()}
            disabled={!canExport}
            className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>Download Image</span>
          </button>
        </div>

        {/* Included Category Sections in Fixed Order with Per-Section Delete */}
        {orderedSections.length > 0 && onDeleteSection && (
          <div
            data-testid="preview-sections-panel"
            className="mt-4 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-3.5"
          >
            <p className="text-xs font-bold uppercase tracking-wide text-[#5C0A1E]">
              Included Sections on A4 Sheet (Spray → Basal Dose → Drip)
            </p>
            <ul className="mt-2 divide-y divide-[#E8D5A3]/70">
              {orderedSections.map((sec) => {
                const productCount = sec.dates.reduce(
                  (sum, d) => sum + getDateBlockChannelItems(d, sec.category).length,
                  0
                );
                return (
                  <li
                    key={sec.category}
                    data-testid={`preview-section-row-${sec.category}`}
                    className="flex items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`text-xs sm:text-sm font-semibold ${
                          sec.category === 'spray' ? 'text-[#5C0A1E]' : 'text-[#0B3D2E]'
                        }`}
                      >
                        {getScheduleCategoryLabel(sec.category)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0B3D2E]">
                        <Check className="h-3 w-3 shrink-0" />
                        {sec.dates.length} {sec.dates.length === 1 ? 'Date' : 'Dates'} ·{' '}
                        {productCount} {productCount === 1 ? 'Product' : 'Products'}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid={`preview-delete-section-${sec.category}`}
                      onClick={() => setPendingDeleteSection(sec.category)}
                      aria-label={`Delete ${getScheduleCategoryLabel(sec.category)} section from preview`}
                      title={`Delete ${getScheduleCategoryLabel(sec.category)} section`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#5C0A1E]/25 bg-[#FFFFFF] text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {isOverflowing && (
          <div
            role="alert"
            data-testid="a4-overflow-warning"
            className="mt-4 flex items-start gap-2.5 rounded-xl border-2 border-[#5C0A1E] bg-[#5C0A1E]/10 px-4 py-3 text-sm font-bold text-[#5C0A1E]"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              The font size is too large for one A4 page. Please reduce the font size or remove some dates.
            </span>
          </div>
        )}

        {actionStatus && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-4 py-3 text-sm text-[#0B3D2E]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionStatus}</span>
          </div>
        )}

        {!loadingSettings && !template && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#C9A227]/60 bg-[#FFF8EC] px-4 py-3 text-sm text-[#5C0A1E]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              No A4 template uploaded in Settings yet. Showing a plain A4 page; upload your clinic
              letterhead in Settings to use your template.
            </span>
          </div>
        )}

        {renderError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-4 py-3 text-sm text-[#5C0A1E]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{renderError}</span>
          </div>
        )}

        {/* Sliders: Schedule Font Size (live A4 only) + Top Template Start Position */}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="preview-font-slider"
                className="inline-flex items-center gap-2 text-sm font-bold text-[#5C0A1E]"
              >
                <Type className="h-4 w-4 shrink-0 text-[#0B3D2E]" />
                <span>Schedule Font Size</span>
                {fontLocked && (
                  <span
                    data-testid="preview-font-locked-badge"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C0A1E]"
                  >
                    (<Lock className="h-3 w-3 shrink-0" /> Locked)
                  </span>
                )}
              </label>
              <span
                data-testid="preview-font-percent-value"
                className="text-sm font-bold tabular-nums text-[#0B3D2E]"
              >
                {fontPercent}%
              </span>
            </div>
            <input
              id="preview-font-slider"
              type="range"
              min={MIN_SCHEDULE_FONT_PERCENT}
              max={MAX_SCHEDULE_FONT_PERCENT}
              step={5}
              value={fontPercent}
              disabled={loadingSettings || fontLocked}
              onChange={(e) => void handleFontSliderChange(Number(e.target.value))}
              className="mt-2.5 w-full accent-[#5C0A1E] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="mt-1 text-xs text-[#2B2118]/75">
              Applies only to A4 schedule preview &amp; shared image (80%–200%, default 130%).
            </p>
          </div>

          <div className="rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="preview-start-slider"
                className="inline-flex items-center gap-2 text-sm font-bold text-[#5C0A1E]"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#0B3D2E]" />
                <span>Schedule Start Position</span>
                {startLocked && (
                  <span
                    data-testid="preview-start-locked-badge"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5C0A1E]"
                  >
                    (<Lock className="h-3 w-3 shrink-0" /> Locked)
                  </span>
                )}
              </label>
              <span
                data-testid="preview-start-percent-value"
                className="text-sm font-bold tabular-nums text-[#0B3D2E]"
              >
                {topPercent}% from top
              </span>
            </div>
            <input
              id="preview-start-slider"
              type="range"
              min={MIN_HEADER_TOP_PERCENT}
              max={MAX_HEADER_TOP_PERCENT}
              step={1}
              value={topPercent}
              disabled={loadingSettings || startLocked}
              onChange={(e) => void handleSliderChange(Number(e.target.value))}
              className="mt-2.5 w-full accent-[#5C0A1E] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="mt-1 text-xs text-[#2B2118]/75">
              Sets how far down the A4 page schedule writing begins below top template area.
            </p>
          </div>
        </div>

        {layoutPlan && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#2B2118]/75">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                layoutPlan.fitsWithinPage ? 'text-[#0B3D2E]' : 'text-[#5C0A1E]'
              }`}
            >
              {layoutPlan.fitsWithinPage ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>
                {layoutPlan.fitsWithinPage
                  ? 'All content fits cleanly inside A4 page bounds.'
                  : 'Content exceeds A4 page height — reduce font size or remove dates.'}
              </span>
            </span>
            <span className="tabular-nums">
              {A4_WIDTH} × {A4_HEIGHT} px · Font: {layoutPlan.fontPercent}% · Row:{' '}
              {layoutPlan.rowFontSize}px · Layout:{' '}
              {layoutPlan.orderedSections.length > 0
                ? layoutPlan.orderedSections
                    .map((s) => getScheduleCategoryLabel(s.category))
                    .join(' · ')
                : layoutPlan.selectedCategory
                  ? `${getScheduleCategoryLabel(layoutPlan.selectedCategory)} Only`
                  : layoutPlan.hasBasal
                    ? 'Spray · Basal · Drip'
                    : 'Spray · Drip (Full Width)'}
            </span>
          </div>
        )}
      </section>

      {/* Exact 210:297 A4 Portrait Canvas Container */}
      <section aria-label="A4 portrait schedule sheet" className="flex justify-center">
        <div
          data-testid="a4-preview-frame"
          data-fits-page={layoutPlan ? String(layoutPlan.fitsWithinPage) : 'pending'}
          data-font-percent={layoutPlan ? String(layoutPlan.fontPercent) : String(fontPercent)}
          data-row-font-size={layoutPlan ? String(layoutPlan.rowFontSize) : 'pending'}
          data-farmer-font-size={layoutPlan ? String(layoutPlan.farmerFontSize) : 'pending'}
          data-scale={layoutPlan ? String(layoutPlan.scale) : 'pending'}
          data-selected-category={layoutPlan?.selectedCategory ?? 'none'}
          data-ordered-sections={
            layoutPlan && layoutPlan.orderedSections.length > 0
              ? layoutPlan.orderedSections.map((s) => s.category).join(',')
              : 'legacy'
          }
          data-has-basal={layoutPlan ? String(layoutPlan.hasBasal) : 'pending'}
          data-used-bottom-y={layoutPlan ? String(layoutPlan.usedBottomY) : 'pending'}
          data-max-bottom-y={layoutPlan ? String(layoutPlan.maxBottomY) : 'pending'}
          data-start-y={layoutPlan ? String(layoutPlan.startY) : 'pending'}
          className="w-full max-w-[780px] aspect-[210/297] overflow-hidden rounded-xl border-2 border-[#C9A227]/75 bg-[#FFFFFF] shadow-md"
        >
          <canvas
            ref={canvasRef}
            aria-label="Rendered A4 pomegranate schedule preview"
            className="block h-full w-full"
          />
        </div>
      </section>

      {/* Preview Per-Section Delete Confirmation Dialog */}
      {pendingDeleteSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-delete-section-title"
          data-testid="preview-confirm-delete-section-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <h3
              id="preview-delete-section-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Delete {getScheduleCategoryLabel(pendingDeleteSection)} Section?
            </h3>
            <p className="mt-2 text-sm text-[#2B2118]/85">
              This will remove only the{' '}
              <span className="font-semibold text-[#5C0A1E]">
                {getScheduleCategoryLabel(pendingDeleteSection)}
              </span>{' '}
              section from this A4 schedule. Other saved sections stay untouched.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPendingDeleteSection(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="preview-confirm-delete-section-button"
                onClick={confirmDeleteSection}
                className="min-h-[44px] flex-1 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90"
              >
                Delete Section
              </button>
            </div>
          </div>
        </div>
      )}

      <DoseWarningDialog
        issues={doseWarnings}
        onClose={() => {
          setDoseWarnings([]);
          onBackToEdit();
        }}
      />
    </div>
  );
};
