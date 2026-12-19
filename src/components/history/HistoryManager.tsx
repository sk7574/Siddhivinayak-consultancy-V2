import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  History as HistoryIcon,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteHistoryEntries,
  deleteHistoryEntry,
  getAllHistory,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  buildDeleteConfirmText,
  filterHistoryRecords,
  filterValidSelectedIds,
  formatHistoryDate,
  removeHistoryIds,
  toggleSelectAllHistory,
  toggleSelectedHistoryId,
  type HistoryRecord,
} from '../../utils/historyLogic';
import {shareOrDownloadFile} from '../../utils/exportFile';
import {getHistoryItemExportNaming} from '../../utils/shareImage';
import {
  SCHEDULE_SHARE_TOAST,
  formatDownloadToast,
  formatHistoryDeleteToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';

type DeleteConfirmation =
  | {mode: 'single'; item: HistoryRecord}
  | {mode: 'multi'; ids: string[]};

export const HistoryManager: React.FC = () => {
  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<DeleteConfirmation | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [viewingItem, setViewingItem] = useState<HistoryRecord | null>(null);
  const [modalSharing, setModalSharing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useBackNavigationLayer(viewingItem !== null, () => setViewingItem(null));
  useBackNavigationLayer(confirmDelete !== null, () => {
    if (!isDeleting) setConfirmDelete(null);
  });

  useEffect(() => {
    if (!confirmDelete) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [confirmDelete]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const list = await getAllHistory();
        if (active) {
          setItems(list);
        }
      } catch {
        if (active) {
          setErrorMessage('Unable to load shared history from device storage.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const visibleItems = useMemo(
    () => filterHistoryRecords(items, searchQuery),
    [items, searchQuery]
  );

  const allSelected =
    visibleItems.length > 0 && visibleItems.every((item) => selectedIds.includes(item.id));

  const handleToggleItem = (id: string) => {
    setSelectedIds((prev) => toggleSelectedHistoryId(prev, id));
  };

  const handleToggleSelectAll = () => {
    setSelectedIds(toggleSelectAllHistory(visibleItems, allSelected));
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || isDeleting) return;
    setErrorMessage('');
    setStatusMessage('');
    setIsDeleting(true);
    try {
      if (confirmDelete.mode === 'single') {
        await deleteHistoryEntry(confirmDelete.item.id);
        const remaining = removeHistoryIds(items, [confirmDelete.item.id]);
        setItems(remaining);
        setSelectedIds((prev) => filterValidSelectedIds(prev, remaining));
        if (viewingItem?.id === confirmDelete.item.id) {
          setViewingItem(null);
        }
        setConfirmDelete(null);
        showSuccessToast(formatHistoryDeleteToast(1));
      } else {
        const deletedCount = confirmDelete.ids.length;
        await deleteHistoryEntries(confirmDelete.ids);
        const remaining = removeHistoryIds(items, confirmDelete.ids);
        setItems(remaining);
        setSelectedIds([]);
        if (viewingItem && confirmDelete.ids.includes(viewingItem.id)) {
          setViewingItem(null);
        }
        setConfirmDelete(null);
        showSuccessToast(formatHistoryDeleteToast(deletedCount));
      }
    } catch {
      const msg = 'Unable to delete selected history item(s). Please try again.';
      setErrorMessage(msg);
      showErrorToast(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReShare = async (item: HistoryRecord) => {
    if (modalSharing) return;
    setErrorMessage('');
    setStatusMessage('');
    setModalSharing(true);
    try {
      const {title, fileName} = getHistoryItemExportNaming(item);
      const {outcome} = await shareOrDownloadFile(fileName, item.imageDataUrl, 'image/png', {
        mode: 'share',
        title,
        text: title,
      });
      if (outcome === 'shared') {
        setStatusMessage(`Re-shared A4 image for ${item.farmerName}.`);
        showSuccessToast(SCHEDULE_SHARE_TOAST);
      } else if (outcome === 'downloaded-fallback') {
        setStatusMessage(
          `Direct share sheet unavailable on this browser. Downloaded image for ${item.farmerName}.`
        );
        showSuccessToast(SCHEDULE_SHARE_TOAST);
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Could not re-share the schedule image.';
      setErrorMessage(msg);
      showErrorToast(msg);
    } finally {
      setModalSharing(false);
    }
  };

  const handleReDownload = async (item: HistoryRecord) => {
    if (modalSharing) return;
    setErrorMessage('');
    setStatusMessage('');
    setModalSharing(true);
    try {
      const {title, fileName} = getHistoryItemExportNaming(item);
      const {outcome, savedFolder} = await shareOrDownloadFile(
        fileName,
        item.imageDataUrl,
        'image/png',
        {
          mode: 'download',
          title,
          text: title,
        }
      );
      if (savedFolder) {
        setStatusMessage(`Image saved to ${savedFolder} folder (${fileName}).`);
        showSuccessToast(`Image saved to ${savedFolder} ✓`);
      } else if (outcome === 'downloaded') {
        setStatusMessage(`Downloaded ${fileName}.`);
        showSuccessToast(formatDownloadToast(fileName));
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Could not download the schedule image.';
      setErrorMessage(msg);
      showErrorToast(msg);
    } finally {
      setModalSharing(false);
    }
  };

  return (
    <div className="px-4 space-y-3">
      {/* Header & Multi-Select Bar */}
      <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
              <HistoryIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#5C0A1E]">Shared History</h2>
              <p className="text-xs sm:text-sm text-[#2B2118]/75">
                {loading
                  ? 'Loading saved schedules...'
                  : `${items.length} ${items.length === 1 ? 'schedule' : 'schedules'} saved · Only shared or downloaded schedules appear here.`}
              </p>
            </div>
          </div>

          {!loading && items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              {visibleItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#5C0A1E] hover:border-[#C9A227] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => {}}
                    aria-label={allSelected ? 'Deselect all schedules' : 'Select all schedules'}
                    className="h-4 w-4 accent-[#5C0A1E] pointer-events-none"
                  />
                  <span>{allSelected ? 'Deselect All' : 'Select All'}</span>
                </button>
              )}

              {selectedIds.length > 0 && (
                <button
                  type="button"
                  data-testid="history-multi-delete-button"
                  onClick={() => {
                    if (selectedIds.length === 0) return;
                    setConfirmDelete({mode: 'multi', ids: selectedIds});
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#5C0A1E] px-4 py-2 text-xs sm:text-sm font-semibold text-[#FFF8EC] shadow-sm hover:bg-[#5C0A1E]/90 transition-colors"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>Delete Selected ({selectedIds.length})</span>
                </button>
              )}
            </div>
          )}
        </div>

        {!loading && items.length > 0 && (
          <div className="mt-4 relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#2B2118]/50"
              aria-hidden="true"
            />
            <input
              id="history-search"
              data-testid="history-search-input"
              type="text"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by farmer name, category (Spray, Basal Dose, Drip), or date..."
              aria-label="Search history by farmer name, category, or date"
              className="min-h-[44px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/60 py-2 pl-10 pr-10 text-sm text-[#2B2118] placeholder:text-[#2B2118]/45 focus:border-[#5C0A1E] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/40"
            />
            {searchQuery && (
              <button
                type="button"
                data-testid="history-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#2B2118]/60 hover:bg-[#E8D5A3]/50 hover:text-[#2B2118]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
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
            data-testid="history-status-message"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-4 py-3 text-sm text-[#0B3D2E]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </section>

      {/* Empty State or Saved History Cards */}
      {!loading && items.length === 0 ? (
        <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-8 text-center shadow-sm">
          <p className="font-display text-lg font-bold text-[#5C0A1E]">No shared schedules yet</p>
          <p className="mt-1 text-sm text-[#2B2118]/75">
            Create a schedule and share or download the A4 image—it will appear here automatically.
            Unshared schedules are never saved.
          </p>
        </section>
      ) : !loading && visibleItems.length === 0 ? (
        <section
          data-testid="history-search-empty"
          className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-8 text-center shadow-sm"
        >
          <p className="font-display text-lg font-bold text-[#5C0A1E]">No matching schedules found</p>
          <p className="mt-1 text-sm text-[#2B2118]/75">
            Try searching another farmer name, category, or date.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2 text-sm font-semibold text-[#5C0A1E] hover:border-[#C9A227]"
          >
            Clear Search
          </button>
        </section>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleItems.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <li
                key={item.id}
                className={`rounded-2xl border bg-[#FFFFFF] p-4 shadow-sm transition-colors ${
                  isSelected ? 'border-[#5C0A1E] bg-[#FFF8EC]/40' : 'border-[#E8D5A3]'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <label className="flex min-h-[44px] min-w-[32px] cursor-pointer items-center justify-center pt-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleItem(item.id)}
                      aria-label={`Select schedule for ${item.farmerName}`}
                      className="h-5 w-5 accent-[#5C0A1E] cursor-pointer"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setViewingItem(item)}
                    aria-label={`View full A4 schedule for ${item.farmerName}`}
                    className="aspect-[210/297] w-20 sm:w-24 shrink-0 overflow-hidden rounded-lg border border-[#C9A227]/70 bg-[#FFF8EC] shadow-xs hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[#C9A227]"
                  >
                    <img
                      src={item.thumbnailDataUrl}
                      alt={`Thumbnail for ${item.farmerName}`}
                      className="h-full w-full object-cover"
                    />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setViewingItem(item)}
                      className="text-left font-display text-base sm:text-lg font-bold text-[#5C0A1E] hover:underline break-words"
                    >
                      {item.farmerName}
                    </button>
                    <p className="text-xs font-medium text-[#2B2118]/75">
                      {formatHistoryDate(item.sharedAt)}
                    </p>
                    <p className="text-xs text-[#2B2118]/65 tabular-nums">
                      {item.dateCount} {item.dateCount === 1 ? 'Date' : 'Dates'} ·{' '}
                      {item.actionType === 'shared' ? 'Shared Image' : 'Downloaded Image'} ·{' '}
                      {item.imageWidth}×{item.imageHeight}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setViewingItem(item)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0B3D2E] px-3 py-1.5 text-xs font-semibold text-[#FFF8EC] hover:bg-[#0B3D2E]/90 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        <span>View &amp; Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDelete({mode: 'single', item})}
                        aria-label={`Delete schedule for ${item.farmerName}`}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#5C0A1E]/30 bg-[#FFF8EC] px-3 py-1.5 text-xs font-semibold text-[#5C0A1E] hover:bg-[#5C0A1E] hover:text-[#FFF8EC] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Full-Resolution A4 Image Viewer & Re-Share Modal */}
      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/80 modal-safe"
        >
          <div className="flex max-h-full w-full max-w-3xl flex-col rounded-2xl border-2 border-[#C9A227] bg-[#FFF8EC] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 bg-[#5C0A1E] px-4 py-3 text-[#FFF8EC]">
              <div className="min-w-0">
                <h3 id="history-modal-title" className="font-display text-base sm:text-lg font-bold truncate">
                  {viewingItem.farmerName}
                </h3>
                <p className="text-xs text-[#E8D5A3]">
                  {formatHistoryDate(viewingItem.sharedAt)} · {viewingItem.imageWidth} ×{' '}
                  {viewingItem.imageHeight} px
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                aria-label="Close full image preview"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFFFFF]/15 text-[#FFF8EC] hover:bg-[#FFFFFF]/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 flex justify-center bg-[#2B2118]/10">
              <img
                src={viewingItem.imageDataUrl}
                alt={`Full A4 schedule for ${viewingItem.farmerName}`}
                className="max-h-[66dvh] w-auto max-w-full rounded-lg border border-[#C9A227]/80 bg-[#FFFFFF] shadow-md object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8D5A3] bg-[#FFFFFF] px-4 py-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <button
                  type="button"
                  onClick={() => void handleReShare(viewingItem)}
                  disabled={modalSharing}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#0B3D2E]/90 disabled:opacity-50"
                >
                  <Share2 className="h-4 w-4 shrink-0" />
                  <span>{modalSharing ? 'Sharing...' : 'Re-Share Image (WhatsApp)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleReDownload(viewingItem)}
                  disabled={modalSharing}
                  className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90 disabled:opacity-50"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download</span>
                </button>

                <button
                  type="button"
                  data-testid="history-modal-delete"
                  onClick={() => setConfirmDelete({mode: 'single', item: viewingItem})}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#5C0A1E]/35 bg-[#FFF8EC] px-4 py-2 text-sm font-semibold text-[#5C0A1E] hover:bg-[#5C0A1E] hover:text-[#FFF8EC] transition-colors"
                >
                  <Trash2 className="h-4 w-4 shrink-0" />
                  <span>Delete</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewingItem(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered Fixed Delete Confirmation Modal (above View & Share + bottom nav) */}
      {confirmDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="history-delete-confirm-text"
          data-testid="history-delete-confirm-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeleting) {
              setConfirmDelete(null);
            }
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#2B2118]/65 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#C9A227] bg-[#FFF8EC] p-6 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#5C0A1E]" />
              <div className="min-w-0">
                <h3
                  id="history-delete-confirm-text"
                  data-testid="history-delete-confirm-message"
                  className="font-display text-base sm:text-lg font-bold text-[#5C0A1E] break-words"
                >
                  {confirmDelete.mode === 'single'
                    ? buildDeleteConfirmText(1, confirmDelete.item.farmerName)
                    : buildDeleteConfirmText(confirmDelete.ids.length)}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#2B2118]/80">
                  This removes the saved image record from History permanently.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                data-testid="history-delete-cancel-btn"
                onClick={() => setConfirmDelete(null)}
                disabled={isDeleting}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:border-[#5C0A1E]/40 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="history-delete-confirm-btn"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] shadow-sm hover:bg-[#5C0A1E]/90 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
