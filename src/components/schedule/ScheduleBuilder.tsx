import React, {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarPlus,
  Check,
  Droplets,
  Layers,
  Phone,
  RotateCcw,
  Sprout,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {DoseWarningDialog} from './DoseWarningDialog';
import {FloatingScheduleActions} from './FloatingScheduleActions';
import {RoyalProductPicker} from './RoyalProductPicker';
import {ScheduleA4Preview} from './ScheduleA4Preview';
import {
  DATA_UPDATED_EVENT,
  clearActiveScheduleDraft,
  getAllBasalDoses,
  getAllContacts,
  getAllProducts,
  loadActiveScheduleDraft,
  saveActiveScheduleDraft,
  touchCatalogItemsLastUsed,
} from '../../db/storage';
import type {ContactRecord} from '../../utils/contactLogic';
import {formatSmartDose, getDoseBasisMeta, type ProductRecord} from '../../utils/productLogic';
import {
  dismissActiveToast,
  formatScheduleSaveToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';
import {
  DUPLICATE_PRODUCT_WARNING_MESSAGE,
  MISSING_DATE_BEFORE_PREVIEW_MESSAGE,
  addNextDateBlock,
  addProductToDateBlock,
  buildDuplicateDateWarningMessage,
  clearAndSwitchScheduleCategory,
  clearSelectedContactInDraft,
  commitCurrentCategoryToDraft,
  createInitialScheduleDraft,
  deleteSavedCategoryFromDraft,
  filterContactsForScheduleSearch,
  filterStrictCategoryProducts,
  findAnyDuplicateDatePair,
  findDuplicateDateInDates,
  formatCalendarDateForInput,
  getDateBlockChannelItems,
  getEffectiveCategorySections,
  getLineDisplayDose,
  getSavedCategoriesInOrder,
  getScheduleCategoryLabel,
  getScheduleZeroOrEmptyDoseIssues,
  hasUnsavedCategoryProgress,
  isCategorySaved,
  isCompleteNormalizedDateInput,
  isLineDoseModified,
  isLineDoseValid,
  isProductAlreadyInDateBlock,
  normalizeScheduleDateDisplay,
  removeDateBlock,
  removeLineFromDraft,
  resetLineDoseToOriginal,
  saveAndSwitchScheduleCategory,
  selectContactInDraft,
  switchScheduleCategoryDirect,
  updateDateBlockText,
  updateLineTemporaryDose,
  validateScheduleBeforePreview,
  type LineScope,
  type ScheduleCategory,
  type ScheduleDoseIssue,
  type ScheduleDraft,
  type ScheduleLineItem,
} from '../../utils/scheduleLogic';

interface ScheduleLineRowProps {
  category: ScheduleCategory;
  item: ScheduleLineItem;
  onDoseChange: (raw: string) => void;
  onReset: () => void;
  onRemove: () => void;
}

const ScheduleLineRow: React.FC<ScheduleLineRowProps> = ({
  category,
  item,
  onDoseChange,
  onReset,
  onRemove,
}) => {
  const modified = isLineDoseModified(item);
  const valid = isLineDoseValid(item);
  const baseUnitHint = item.formulation === 'Powder' ? 'GM' : 'ML';
  const displayDose = getLineDisplayDose(item);
  const basisMeta = getDoseBasisMeta(category);

  return (
    <li className="py-3 first:pt-1 last:pb-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 flex-1 break-words text-sm sm:text-base font-semibold text-[#2B2118]">
          {item.name}
        </span>
        <span className="shrink-0 whitespace-nowrap text-sm sm:text-base font-bold tabular-nums text-[#5C0A1E]">
          {displayDose || (item.doseRaw.trim() === '' ? '—' : `0 ${baseUnitHint}`)}
          {displayDose && basisMeta && (
            <span className="ml-1 text-xs font-normal text-[#2B2118]/65">
              {basisMeta.shortSlashSuffix}
            </span>
          )}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex flex-wrap items-center gap-1.5 text-xs text-[#2B2118]/75">
            <span>Dose ({baseUnitHint}):</span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={item.doseRaw}
              onChange={(e) => onDoseChange(e.target.value)}
              aria-label={`Temporary dose for ${item.name}`}
              className="w-24 rounded-lg border border-[#E8D5A3] bg-[#FFF8EC] px-2.5 py-1.5 text-xs sm:text-sm font-semibold tabular-nums text-[#2B2118] focus:border-[#5C0A1E] focus:outline-none"
            />
            {basisMeta && (
              <span className="text-[11px] font-normal text-[#2B2118]/65">
                {basisMeta.perBasisPhrase}
              </span>
            )}
          </label>

          {modified && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E8D5A3] bg-[#FFF8EC] px-2 py-1 text-xs font-medium text-[#0B3D2E] hover:border-[#0B3D2E]"
              title={`Restore original dose (${formatSmartDose(item.originalDoseValue, item.formulation)})`}
            >
              <RotateCcw className="h-3 w-3 shrink-0" />
              <span>Reset ({formatSmartDose(item.originalDoseValue, item.formulation)})</span>
            </button>
          )}

          {!valid && (
            <span className="text-xs font-medium text-[#5C0A1E]">Enter dose &gt; 0</span>
          )}
        </div>

        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${item.name}`}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#5C0A1E]/80 transition-colors hover:bg-[#5C0A1E]/10 hover:text-[#5C0A1E]"
        >
          <Trash2 className="h-3.5 w-3.5 shrink-0" />
          <span>Remove</span>
        </button>
      </div>
    </li>
  );
};

export const ScheduleBuilder: React.FC = () => {
  const idCounterRef = useRef(1);
  const nextId = (prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}_${Date.now()}_${idCounterRef.current}`;
  };

  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [draft, setDraft] = useState<ScheduleDraft>(
    () => loadActiveScheduleDraft() ?? createInitialScheduleDraft('date_initial_1')
  );
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basalDoses, setBasalDoses] = useState<ProductRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [isContactDropdownOpen, setIsContactDropdownOpen] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [highlightedDateId, setHighlightedDateId] = useState<string | null>(null);
  const [doseWarnings, setDoseWarnings] = useState<ScheduleDoseIssue[]>([]);
  const [duplicateDateWarning, setDuplicateDateWarning] = useState<string | null>(null);
  const [duplicateProductWarning, setDuplicateProductWarning] = useState<string | null>(null);
  const [pendingCategorySwitch, setPendingCategorySwitch] = useState<ScheduleCategory | null>(null);
  const [pendingSectionDelete, setPendingSectionDelete] = useState<ScheduleCategory | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const editStartDateRef = useRef<Record<string, string>>({});
  const dateFieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const farmerFieldWrapperRef = useRef<HTMLDivElement | null>(null);

  useBackNavigationLayer(mode === 'preview', () => setMode('edit'));
  useBackNavigationLayer(pendingCategorySwitch !== null, () => setPendingCategorySwitch(null));
  useBackNavigationLayer(pendingSectionDelete !== null, () => setPendingSectionDelete(null));
  useBackNavigationLayer(confirmClearAll, () => setConfirmClearAll(false));
  useBackNavigationLayer(doseWarnings.length > 0, () => setDoseWarnings([]));
  useBackNavigationLayer(duplicateDateWarning !== null, () => setDuplicateDateWarning(null));
  useBackNavigationLayer(
    duplicateProductWarning !== null,
    () => setDuplicateProductWarning(null)
  );

  useEffect(() => {
    saveActiveScheduleDraft(draft);
  }, [draft]);

  useEffect(() => {
    if (!isContactDropdownOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (
        farmerFieldWrapperRef.current &&
        !farmerFieldWrapperRef.current.contains(event.target as Node)
      ) {
        setIsContactDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [isContactDropdownOpen]);

  useEffect(() => {
    let active = true;
    const loadCatalogs = async () => {
      try {
        const [loadedProducts, loadedBasal, loadedContacts] = await Promise.all([
          getAllProducts(),
          getAllBasalDoses(),
          getAllContacts().catch(() => [] as ContactRecord[]),
        ]);
        if (active) {
          setProducts(loadedProducts);
          setBasalDoses(loadedBasal);
          setContacts(loadedContacts);
        }
      } catch {
        if (active) {
          setLoadError('Unable to load saved Products and Basal Doses from device storage.');
        }
      } finally {
        if (active) {
          setLoadingCatalog(false);
        }
      }
    };
    void loadCatalogs();
    const handleDataUpdated = () => {
      void loadCatalogs();
    };
    window.addEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    return () => {
      active = false;
      window.removeEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    };
  }, []);

  const handleCategoryClick = (nextCategory: ScheduleCategory) => {
    setValidationError(null);
    setHighlightedDateId(null);
    if (draft.category === nextCategory) return;

    if (draft.category !== null && hasUnsavedCategoryProgress(draft)) {
      setPendingCategorySwitch(nextCategory);
      return;
    }

    setDraft((prev) => switchScheduleCategoryDirect(prev, nextCategory, nextId('date')));
  };

  const confirmSaveAndSwitch = () => {
    if (!pendingCategorySwitch) return;
    if (findAnyDuplicateDatePair(draft.dates)) {
      setPendingCategorySwitch(null);
      setDuplicateDateWarning(buildDuplicateDateWarningMessage(draft.category));
      return;
    }
    const doseIssues = getScheduleZeroOrEmptyDoseIssues(draft, {scope: 'all'});
    if (doseIssues.length > 0) {
      setPendingCategorySwitch(null);
      setDoseWarnings(doseIssues);
      return;
    }
    const savedCategoryLabel = getScheduleCategoryLabel(draft.category);
    setDraft((prev) => saveAndSwitchScheduleCategory(prev, pendingCategorySwitch, nextId('date')));
    setPendingCategorySwitch(null);
    setValidationError(null);
    setHighlightedDateId(null);
    showSuccessToast(formatScheduleSaveToast(savedCategoryLabel));
  };

  const confirmClearAndSwitch = () => {
    if (!pendingCategorySwitch) return;
    setDraft((prev) => clearAndSwitchScheduleCategory(prev, pendingCategorySwitch, nextId('date')));
    setPendingCategorySwitch(null);
    setValidationError(null);
    setHighlightedDateId(null);
  };

  const handleCommitCurrentCategory = (): ScheduleDraft => {
    const committed = commitCurrentCategoryToDraft(draft);
    setDraft(committed);
    saveActiveScheduleDraft(committed);
    return committed;
  };

  const handleDeleteSection = (category: ScheduleCategory) => {
    setDraft((prev) => deleteSavedCategoryFromDraft(prev, category, nextId('date')));
    setValidationError(null);
    setHighlightedDateId(null);
  };

  const confirmDeleteSectionAction = () => {
    if (!pendingSectionDelete) return;
    handleDeleteSection(pendingSectionDelete);
    setPendingSectionDelete(null);
  };

  const scrollToDateField = (dateId: string) => {
    requestAnimationFrame(() => {
      const container = dateFieldRefs.current[dateId];
      if (!container) return;
      const headerEl = document.querySelector<HTMLElement>('[data-testid="app-header"]');
      const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 56;
      const rect = container.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 0;
      const isVisible = rect.top >= headerHeight + 12 && rect.bottom <= viewportHeight - 72;
      if (!isVisible) {
        container.scrollIntoView({behavior: 'smooth', block: 'center'});
      }
      container.querySelector<HTMLInputElement>('input[type="text"]')?.focus({preventScroll: true});
    });
  };

  const handleOpenPreview = () => {
    if (findAnyDuplicateDatePair(draft.dates)) {
      setDuplicateDateWarning(buildDuplicateDateWarningMessage(draft.category));
      setMode('edit');
      return;
    }
    const doseIssues = getScheduleZeroOrEmptyDoseIssues(draft, {scope: 'all'});
    if (doseIssues.length > 0) {
      setDoseWarnings(doseIssues);
      setMode('edit');
      return;
    }
    const check = validateScheduleBeforePreview(draft);
    if (!check.ok) {
      setValidationError(check.error);
      if (check.field === 'date' && check.missingDateId) {
        if (check.missingDateCategory && draft.category !== check.missingDateCategory) {
          if (draft.category === null || !hasUnsavedCategoryProgress(draft)) {
            setDraft((prev) =>
              switchScheduleCategoryDirect(prev, check.missingDateCategory!, nextId('date'))
            );
          } else {
            setDraft((prev) =>
              saveAndSwitchScheduleCategory(prev, check.missingDateCategory!, nextId('date'))
            );
          }
        }
        setHighlightedDateId(check.missingDateId);
        showErrorToast(check.error);
        scrollToDateField(check.missingDateId);
      } else {
        setHighlightedDateId(null);
        showErrorToast(check.error);
      }
      setMode('edit');
      return;
    }
    dismissActiveToast();
    setValidationError(null);
    setHighlightedDateId(null);
    setMode('preview');
  };

  const handleSelectDateProduct = (dateId: string, product: ProductRecord) => {
    if (!draft.category) return;
    const category = draft.category;
    const targetBlock = draft.dates.find((d) => d.id === dateId);
    if (isProductAlreadyInDateBlock(targetBlock, category, product)) {
      setDuplicateProductWarning(DUPLICATE_PRODUCT_WARNING_MESSAGE);
      return;
    }
    setDraft((prev) =>
      addProductToDateBlock(prev, dateId, category, product, nextId('line'))
    );
    const optimisticTs = Date.now();
    if (category === 'basal') {
      setBasalDoses((prev) =>
        prev.map((item) =>
          item.id === product.id ? {...item, lastUsedAt: optimisticTs} : item
        )
      );
      void touchCatalogItemsLastUsed([], [product.id]);
    } else {
      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id ? {...item, lastUsedAt: optimisticTs} : item
        )
      );
      void touchCatalogItemsLastUsed([product.id], []);
    }
  };

  const handleDoseChange = (scope: LineScope, lineId: string, raw: string) => {
    setDraft((prev) => updateLineTemporaryDose(prev, scope, lineId, raw));
  };

  const handleResetDose = (scope: LineScope, lineId: string) => {
    setDraft((prev) => resetLineDoseToOriginal(prev, scope, lineId));
  };

  const handleRemoveLine = (scope: LineScope, lineId: string) => {
    setDraft((prev) => removeLineFromDraft(prev, scope, lineId));
  };

  const confirmResetAllSchedule = () => {
    clearActiveScheduleDraft();
    setDraft(createInitialScheduleDraft(nextId('date'), null));
    setIsContactDropdownOpen(false);
    setValidationError(null);
    setHighlightedDateId(null);
    setConfirmClearAll(false);
  };

  const handleSelectContact = (contact: ContactRecord) => {
    setDraft((prev) => selectContactInDraft(prev, contact));
    setIsContactDropdownOpen(false);
    if (validationError) setValidationError(null);
  };

  const handleClearSelectedContact = () => {
    setDraft((prev) => clearSelectedContactInDraft(prev));
  };

  const matchingContacts = filterContactsForScheduleSearch(contacts, draft.farmerName);
  const showContactSuggestions =
    isContactDropdownOpen && contacts.length > 0 && matchingContacts.length > 0;

  const strictCategoryProducts = filterStrictCategoryProducts(
    products,
    basalDoses,
    draft.category
  );
  const savedCategories = getSavedCategoriesInOrder(draft);
  const effectiveSections = getEffectiveCategorySections(draft);
  const deletableSections = effectiveSections.filter((sec) => {
    if (sec.isSaved) return true;
    return sec.isCurrent && hasUnsavedCategoryProgress(draft);
  });

  return (
    <>
      <div className="px-4 space-y-3">
        {/* Mode Switcher: Selection vs A4 Preview */}
        <div
          role="tablist"
          aria-label="Schedule builder steps"
          className="grid grid-cols-2 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-1.5 shadow-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'edit'}
            onClick={() => setMode('edit')}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              mode === 'edit'
                ? 'bg-[#5C0A1E] text-[#FFF8EC] shadow-sm'
                : 'text-[#5C0A1E] hover:bg-[#FFF8EC]'
            }`}
          >
            1. Select Products
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'preview'}
            onClick={handleOpenPreview}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              mode === 'preview'
                ? 'bg-[#5C0A1E] text-[#FFF8EC] shadow-sm'
                : 'text-[#5C0A1E] hover:bg-[#FFF8EC]'
            }`}
          >
            2. A4 Preview
          </button>
        </div>

        {mode === 'preview' ? (
          <ScheduleA4Preview
            draft={draft}
            onBackToEdit={() => setMode('edit')}
            onCommitCurrentCategory={handleCommitCurrentCategory}
            onDeleteSection={handleDeleteSection}
          />
        ) : (
          <div className="space-y-3 pb-36 md:pb-36">
            {/* Farmer Details & Category Selection Card */}
            <section
              aria-labelledby="schedule-farmer-heading"
              className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="schedule-farmer-heading"
                    className="font-display text-xl font-bold text-[#5C0A1E]"
                  >
                    Create Farmer Schedule
                  </h2>
                  <p className="text-xs sm:text-sm text-[#2B2118]/75">
                    Enter farmer name, build Spray, Basal Dose, or Drip one by one, and combine
                    saved sections on one A4 sheet.
                  </p>
                </div>
              </div>

              {loadError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-[#5C0A1E]/25 bg-[#5C0A1E]/10 px-4 py-3 text-sm text-[#5C0A1E]"
                >
                  {loadError}
                </div>
              )}

              {validationError && (
                <div
                  role="alert"
                  data-testid="schedule-preview-error"
                  className="mt-4 flex items-start gap-2 rounded-xl border-2 border-[#5C0A1E]/40 bg-[#5C0A1E]/10 px-4 py-3 text-sm font-semibold text-[#5C0A1E]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="mt-5">
                <label
                  htmlFor="farmer-name-input"
                  className="block text-sm font-semibold text-[#5C0A1E]"
                >
                  Farmer Name (Required)
                </label>

                <div ref={farmerFieldWrapperRef} className="relative mt-1.5">
                  <input
                    id="farmer-name-input"
                    type="text"
                    value={draft.farmerName}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={showContactSuggestions}
                    aria-controls="schedule-contact-suggestions"
                    onFocus={() => {
                      if (
                        contacts.length > 0 &&
                        !draft.selectedContactMobile &&
                        draft.farmerName.trim().length > 0
                      ) {
                        setIsContactDropdownOpen(true);
                      }
                    }}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setDraft((prev) => ({...prev, farmerName: nextName}));
                      if (contacts.length > 0) {
                        setIsContactDropdownOpen(nextName.trim().length > 0);
                      }
                      if (validationError) setValidationError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && isContactDropdownOpen) {
                        setIsContactDropdownOpen(false);
                      }
                    }}
                    placeholder="e.g. Ramesh Patil (Plot No. 2)"
                    className="min-h-[46px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2.5 text-sm sm:text-base text-[#2B2118] placeholder:text-[#2B2118]/45 focus:border-[#5C0A1E] focus:outline-none"
                  />

                  {showContactSuggestions && (
                    <ul
                      id="schedule-contact-suggestions"
                      role="listbox"
                      aria-label="Matching farmer contacts"
                      data-testid="schedule-contact-suggestions"
                      className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-60 overflow-y-auto divide-y divide-[#E8D5A3]/70 rounded-xl border-2 border-[#C9A227] bg-[#FFFFFF] shadow-lg"
                    >
                      {matchingContacts.map((contact) => (
                        <li key={contact.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={draft.selectedContactId === contact.id}
                            data-testid="schedule-contact-suggestion"
                            onClick={() => handleSelectContact(contact)}
                            className="flex min-h-[46px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#FFF8EC] focus:bg-[#FFF8EC] focus:outline-none"
                          >
                            <span className="min-w-0 truncate text-sm font-semibold text-[#2B2118]">
                              {contact.name}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold tabular-nums text-[#0B3D2E]">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-[#5C0A1E]/75" aria-hidden="true" />
                              <span>{contact.mobile}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {draft.selectedContactMobile && (
                  <div
                    data-testid="schedule-selected-contact-box"
                    className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-[#0B3D2E]/30 bg-[#0B3D2E]/8 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0 text-[#0B3D2E]" aria-hidden="true" />
                      <div className="min-w-0 text-xs sm:text-sm text-[#2B2118]">
                        <span className="font-medium text-[#2B2118]/75">Contact Mobile: </span>
                        <span
                          data-testid="schedule-selected-contact-mobile"
                          className="font-bold tabular-nums text-[#0B3D2E] select-none"
                        >
                          {draft.selectedContactMobile}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearSelectedContact}
                      aria-label="Remove selected contact"
                      data-testid="schedule-clear-selected-contact"
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-[#5C0A1E]/25 bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC]"
                    >
                      <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 3 Category Selection Buttons with Saved / Editing status */}
              <div className="mt-5">
                <span className="block text-sm font-semibold text-[#5C0A1E]">
                  Schedule Category
                </span>
                <div
                  role="group"
                  aria-label="Schedule category"
                  className="mt-2 grid grid-cols-3 gap-2"
                >
                  {(
                    [
                      {
                        id: 'spray' as ScheduleCategory,
                        label: 'Spray',
                        activeBg: 'border-[#5C0A1E] bg-[#5C0A1E] text-[#FFF8EC] shadow-sm',
                        Icon: Droplets,
                      },
                      {
                        id: 'basal' as ScheduleCategory,
                        label: 'Basal Dose',
                        activeBg: 'border-[#0B3D2E] bg-[#0B3D2E] text-[#FFF8EC] shadow-sm',
                        Icon: Layers,
                      },
                      {
                        id: 'drip' as ScheduleCategory,
                        label: 'Drip',
                        activeBg: 'border-[#0B3D2E] bg-[#0B3D2E] text-[#FFF8EC] shadow-sm',
                        Icon: Sprout,
                      },
                    ] as const
                  ).map(({id, label, activeBg, Icon}) => {
                    const isEditing = draft.category === id;
                    const isSaved = isCategorySaved(draft, id);
                    const statusText = isEditing ? 'Editing' : isSaved ? 'Saved' : '';
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`schedule-category-${id}`}
                        data-status={isEditing ? 'editing' : isSaved ? 'saved' : 'empty'}
                        aria-pressed={isEditing}
                        onClick={() => handleCategoryClick(id)}
                        className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                          isEditing
                            ? activeBg
                            : isSaved
                              ? 'border-[#0B3D2E]/50 bg-[#0B3D2E]/8 text-[#0B3D2E] hover:border-[#0B3D2E]'
                              : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:border-[#C9A227] hover:bg-[#E8D5A3]/35'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{label}</span>
                        </span>
                        {statusText && (
                          <span
                            data-testid={`category-status-${id}`}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                              isEditing
                                ? 'text-[#E8D5A3]'
                                : 'text-[#0B3D2E]'
                            }`}
                          >
                            {!isEditing && isSaved && <Check className="h-3 w-3 shrink-0" />}
                            <span>{statusText}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved / Active Sections Overview with Per-Section Delete */}
              {deletableSections.length > 0 && (
                <div
                  data-testid="saved-sections-panel"
                  className="mt-4 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/70 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#5C0A1E]">
                      Farmer Schedule Sections (A4 Order: Spray → Basal Dose → Drip)
                    </p>
                  </div>
                  <ul className="mt-2.5 divide-y divide-[#E8D5A3]/70">
                    {deletableSections.map((sec) => {
                      const productCount = sec.dates.reduce(
                        (sum, d) => sum + getDateBlockChannelItems(d, sec.category).length,
                        0
                      );
                      const dateCount = sec.dates.filter(
                        (d) =>
                          d.dateText.trim().length > 0 ||
                          getDateBlockChannelItems(d, sec.category).length > 0
                      ).length;
                      return (
                        <li
                          key={sec.category}
                          data-testid={`form-section-row-${sec.category}`}
                          className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                        >
                          <button
                            type="button"
                            onClick={() => handleCategoryClick(sec.category)}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[#E8D5A3]/30"
                          >
                            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#2B2118]">
                              <span
                                className={
                                  sec.category === 'spray' ? 'text-[#5C0A1E]' : 'text-[#0B3D2E]'
                                }
                              >
                                {getScheduleCategoryLabel(sec.category)}
                              </span>
                              {sec.isCurrent ? (
                                <span className="text-[11px] font-semibold text-[#5C0A1E]">
                                  (Editing)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0B3D2E]">
                                  <Check className="h-3 w-3 shrink-0" />
                                  Saved
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 text-xs text-[#2B2118]/70 tabular-nums">
                              {dateCount} {dateCount === 1 ? 'Date' : 'Dates'} · {productCount}{' '}
                              {productCount === 1 ? 'Product' : 'Products'}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`delete-section-${sec.category}`}
                            onClick={() => setPendingSectionDelete(sec.category)}
                            aria-label={`Delete ${getScheduleCategoryLabel(sec.category)} section`}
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
            </section>

            {draft.category === null ? (
              <section
                data-testid="select-category-prompt"
                className="rounded-2xl border border-[#C9A227]/70 bg-[#FFF8EC] p-5 text-center shadow-sm"
              >
                <p className="text-sm font-semibold text-[#5C0A1E]">
                  {savedCategories.length > 0
                    ? 'Select Spray, Basal Dose, or Drip above to edit or add another section.'
                    : 'Select Spray, Basal Dose, or Drip above to add date-wise products.'}
                </p>
                <p className="mt-1 text-xs text-[#2B2118]/75">
                  All saved categories appear together on one A4 sheet in Spray → Basal Dose → Drip
                  order.
                </p>
              </section>
            ) : (
              <>
                {/* Date Blocks — Only Active Single Category Section Shown */}
                {draft.dates.map((dateBlock, index) => {
                  const dateItems = getDateBlockChannelItems(dateBlock, draft.category!);
                  const isSpray = draft.category === 'spray';
                  const isBasal = draft.category === 'basal';

                  const sectionTitle = isSpray
                    ? 'Spray Products'
                    : isBasal
                      ? 'Basal Dose Products'
                      : 'Drip Products';

                  const sectionUnitHint = getDoseBasisMeta(draft.category)?.doseBasisLabel ?? '';

                  const pickerTriggerLabel = isSpray
                    ? 'Select Spray product to add...'
                    : isBasal
                      ? 'Select Basal Dose to add...'
                      : 'Select Drip product to add...';

                  const emptyDateText = isSpray
                    ? 'No spray products selected for this date yet.'
                    : isBasal
                      ? 'No basal doses selected for this date yet.'
                      : 'No drip products selected for this date yet.';

                  const isDateHighlighted = highlightedDateId === dateBlock.id;

                  return (
                    <section
                      key={dateBlock.id}
                      aria-labelledby={`date-block-heading-${dateBlock.id}`}
                      className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-[#E8D5A3]/75 pb-3">
                        <h3
                          id={`date-block-heading-${dateBlock.id}`}
                          className="font-display text-lg font-bold text-[#5C0A1E]"
                        >
                          Date {index + 1}
                          {dateBlock.dateText.trim() ? ` — ${dateBlock.dateText.trim()}` : ''}
                        </h3>
                        {draft.dates.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraft((prev) => removeDateBlock(prev, dateBlock.id));
                              if (highlightedDateId === dateBlock.id) {
                                setHighlightedDateId(null);
                                if (validationError === MISSING_DATE_BEFORE_PREVIEW_MESSAGE) {
                                  setValidationError(null);
                                }
                              }
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#5C0A1E]/25 bg-[#FFF8EC] px-3 py-1.5 text-xs font-semibold text-[#5C0A1E] hover:bg-[#5C0A1E] hover:text-[#FFF8EC] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Remove Date</span>
                          </button>
                        )}
                      </div>

                      {/* Single Date Box: Manual Input + Inline Calendar Icon */}
                      <div
                        ref={(el) => {
                          if (el) {
                            dateFieldRefs.current[dateBlock.id] = el;
                          } else {
                            delete dateFieldRefs.current[dateBlock.id];
                          }
                        }}
                        className="mt-4"
                      >
                        <label
                          htmlFor={`date-text-${dateBlock.id}`}
                          className={`block text-sm font-semibold ${
                            isDateHighlighted ? 'text-red-700' : 'text-[#2B2118]'
                          }`}
                        >
                          Schedule Date (type manually or tap calendar icon)
                        </label>
                        <div data-testid="single-date-field" className="relative mt-1.5">
                          <input
                            id={`date-text-${dateBlock.id}`}
                            type="text"
                            value={dateBlock.dateText}
                            aria-invalid={isDateHighlighted || undefined}
                            data-date-invalid={isDateHighlighted ? 'true' : undefined}
                            onFocus={() => {
                              editStartDateRef.current[dateBlock.id] = dateBlock.dateText;
                            }}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              if (
                                isCompleteNormalizedDateInput(rawVal) &&
                                findDuplicateDateInDates(draft.dates, dateBlock.id, rawVal)
                              ) {
                                const fallbackVal = editStartDateRef.current[dateBlock.id] ?? '';
                                const safeFallback = findDuplicateDateInDates(
                                  draft.dates,
                                  dateBlock.id,
                                  fallbackVal
                                )
                                  ? ''
                                  : fallbackVal;
                                setDraft((prev) =>
                                  updateDateBlockText(prev, dateBlock.id, safeFallback)
                                );
                                setDuplicateDateWarning(
                                  buildDuplicateDateWarningMessage(draft.category)
                                );
                                return;
                              }
                              setDraft((prev) =>
                                updateDateBlockText(prev, dateBlock.id, rawVal)
                              );
                              if (rawVal.trim().length > 0 && highlightedDateId === dateBlock.id) {
                                setHighlightedDateId(null);
                                if (validationError === MISSING_DATE_BEFORE_PREVIEW_MESSAGE) {
                                  setValidationError(null);
                                  dismissActiveToast();
                                }
                              }
                            }}
                            onBlur={(e) => {
                              const formatted = normalizeScheduleDateDisplay(e.target.value);
                              if (findDuplicateDateInDates(draft.dates, dateBlock.id, formatted)) {
                                const fallbackVal = editStartDateRef.current[dateBlock.id] ?? '';
                                const safeFallback = findDuplicateDateInDates(
                                  draft.dates,
                                  dateBlock.id,
                                  fallbackVal
                                )
                                  ? ''
                                  : fallbackVal;
                                setDraft((prev) =>
                                  updateDateBlockText(prev, dateBlock.id, safeFallback)
                                );
                                setDuplicateDateWarning(
                                  buildDuplicateDateWarningMessage(draft.category)
                                );
                                return;
                              }
                              if (formatted !== e.target.value) {
                                editStartDateRef.current[dateBlock.id] = formatted;
                                setDraft((prev) =>
                                  updateDateBlockText(prev, dateBlock.id, formatted)
                                );
                              }
                            }}
                            placeholder="e.g. 18 Dec 2026"
                            className={`min-h-[46px] w-full rounded-xl border py-2.5 pl-4 pr-12 text-sm text-[#2B2118] placeholder:text-[#2B2118]/45 focus:outline-none transition-colors ${
                              isDateHighlighted
                                ? 'border-red-600 bg-red-50/70 ring-2 ring-red-500/35 focus:border-red-600'
                                : 'border-[#E8D5A3] bg-[#FFF8EC] focus:border-[#5C0A1E]'
                            }`}
                          />
                          <div
                            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C0A1E] transition-colors hover:bg-[#E8D5A3]/45"
                            title="Open calendar picker"
                          >
                            <Calendar
                              className="pointer-events-none h-5 w-5"
                              aria-hidden="true"
                            />
                            <input
                              type="date"
                              aria-label={`Pick calendar date for Date ${index + 1}`}
                              onChange={(e) => {
                                if (e.target.value) {
                                  const formatted = formatCalendarDateForInput(e.target.value);
                                  if (
                                    findDuplicateDateInDates(draft.dates, dateBlock.id, formatted)
                                  ) {
                                    e.target.value = '';
                                    setDuplicateDateWarning(
                                      buildDuplicateDateWarningMessage(draft.category)
                                    );
                                    return;
                                  }
                                  editStartDateRef.current[dateBlock.id] = formatted;
                                  setDraft((prev) =>
                                    updateDateBlockText(prev, dateBlock.id, formatted)
                                  );
                                  if (highlightedDateId === dateBlock.id) {
                                    setHighlightedDateId(null);
                                    if (validationError === MISSING_DATE_BEFORE_PREVIEW_MESSAGE) {
                                      setValidationError(null);
                                      dismissActiveToast();
                                    }
                                  }
                                }
                              }}
                              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                          </div>
                        </div>
                        {isDateHighlighted && (
                          <p
                            role="alert"
                            data-testid={`date-required-error-${dateBlock.id}`}
                            className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-red-700"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>{MISSING_DATE_BEFORE_PREVIEW_MESSAGE}</span>
                          </p>
                        )}
                      </div>

                      {/* Single Selected Category Section Only */}
                      <div
                        data-testid={`date-${draft.category}-section`}
                        className="mt-5 rounded-xl border border-[#E8D5A3]/80 bg-[#FFF8EC]/55 p-4"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {isSpray ? (
                              <Droplets className="h-4 w-4 shrink-0 text-[#5C0A1E]" />
                            ) : isBasal ? (
                              <Layers className="h-4 w-4 shrink-0 text-[#0B3D2E]" />
                            ) : (
                              <Sprout className="h-4 w-4 shrink-0 text-[#0B3D2E]" />
                            )}
                            <h4
                              className={`font-display text-base font-bold ${
                                isSpray ? 'text-[#5C0A1E]' : 'text-[#0B3D2E]'
                              }`}
                            >
                              {sectionTitle}
                            </h4>
                          </div>
                          <span
                            data-testid="schedule-section-dose-basis"
                            className="text-xs font-normal text-[#2B2118]/70 whitespace-nowrap"
                          >
                            {sectionUnitHint}
                          </span>
                        </div>

                        <div className="mt-3">
                          <RoyalProductPicker
                            category={draft.category!}
                            strictProducts={strictCategoryProducts}
                            selectedItems={dateItems}
                            loading={loadingCatalog}
                            triggerLabel={pickerTriggerLabel}
                            triggerAriaLabel={`Add ${getScheduleCategoryLabel(draft.category)} product for Date ${index + 1}`}
                            onSelect={(product) => handleSelectDateProduct(dateBlock.id, product)}
                          />
                        </div>

                        {dateItems.length === 0 ? (
                          <p className="mt-3 text-xs text-[#2B2118]/60">{emptyDateText}</p>
                        ) : (
                          <ul className="mt-3 divide-y divide-[#E8D5A3]/70">
                            {dateItems.map((item) => (
                              <ScheduleLineRow
                                key={item.lineId}
                                category={draft.category!}
                                item={item}
                                onDoseChange={(raw) =>
                                  handleDoseChange(
                                    {kind: 'date', dateId: dateBlock.id, channel: draft.category!},
                                    item.lineId,
                                    raw
                                  )
                                }
                                onReset={() =>
                                  handleResetDose(
                                    {kind: 'date', dateId: dateBlock.id, channel: draft.category!},
                                    item.lineId
                                  )
                                }
                                onRemove={() =>
                                  handleRemoveLine(
                                    {kind: 'date', dateId: dateBlock.id, channel: draft.category!},
                                    item.lineId
                                  )
                                }
                              />
                            ))}
                          </ul>
                        )}
                      </div>
                    </section>
                  );
                })}

                {/* Add Next Date Button */}
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      if (findAnyDuplicateDatePair(draft.dates)) {
                        setDuplicateDateWarning(buildDuplicateDateWarningMessage(draft.category));
                        return;
                      }
                      setDraft((prev) => addNextDateBlock(prev, nextId('date')));
                    }}
                    className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-6 py-3 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
                  >
                    <CalendarPlus className="h-4 w-4 shrink-0" />
                    <span>Add Next Date</span>
                  </button>
                </div>
              </>
            )}

            <FloatingScheduleActions
              onClearAll={() => setConfirmClearAll(true)}
              onPreview={handleOpenPreview}
            />
          </div>
        )}
      </div>

      {/* Category Switch 3-Option Dialog: Cancel / Clear & Switch / Save & Switch */}
      {pendingCategorySwitch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-category-switch-title"
          data-testid="confirm-category-switch-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <h3
              id="confirm-category-switch-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Switch Schedule Category?
            </h3>
            <p className="mt-2 text-sm text-[#2B2118]/85">
              You have edits in{' '}
              <span className="font-semibold text-[#5C0A1E]">
                {getScheduleCategoryLabel(draft.category)}
              </span>
              . Save it to include on this farmer&apos;s A4 sheet before switching to{' '}
              <span className="font-semibold text-[#0B3D2E]">
                {getScheduleCategoryLabel(pendingCategorySwitch)}
              </span>
              , or clear only this unsaved form.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingCategorySwitch(null)}
                className="min-h-[44px] rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmClearAndSwitch}
                className="min-h-[44px] rounded-xl border border-[#5C0A1E]/40 bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#5C0A1E] hover:bg-[#5C0A1E]/10"
              >
                Clear &amp; Switch
              </button>
              <button
                type="button"
                data-testid="save-and-switch-button"
                onClick={confirmSaveAndSwitch}
                className="min-h-[44px] rounded-xl bg-[#5C0A1E] px-5 py-2 text-sm font-bold text-[#FFF8EC] shadow-sm hover:bg-[#5C0A1E]/90"
              >
                Save &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Per-Section Delete Confirmation Dialog */}
      {pendingSectionDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-section-title"
          data-testid="confirm-delete-section-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <h3
              id="confirm-delete-section-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Delete {getScheduleCategoryLabel(pendingSectionDelete)} Section?
            </h3>
            <p className="mt-2 text-sm text-[#2B2118]/85">
              This will remove only the{' '}
              <span className="font-semibold text-[#5C0A1E]">
                {getScheduleCategoryLabel(pendingSectionDelete)}
              </span>{' '}
              section. Farmer name and any other saved categories will stay intact.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPendingSectionDelete(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-delete-section-button"
                onClick={confirmDeleteSectionAction}
                className="min-h-[44px] flex-1 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90"
              >
                Delete Section
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Schedule / Clear All Confirmation Dialog */}
      {confirmClearAll && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-clear-all-title"
          data-testid="confirm-clear-all-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <h3
              id="confirm-clear-all-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Start New Schedule?
            </h3>
            <p className="mt-2 text-sm text-[#2B2118]/85">
              This will clear the farmer name and all saved categories (Spray, Basal Dose, and
              Drip) from this draft.
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-clear-all-button"
                onClick={confirmResetAllSchedule}
                className="min-h-[44px] flex-1 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90"
              >
                Clear All
              </button>
            </div>
          </div>
        </div>
      )}

      <DoseWarningDialog issues={doseWarnings} onClose={() => setDoseWarnings([])} />

      {/* Duplicate Date Warning Dialog */}
      {duplicateDateWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="duplicate-date-warning-title"
          data-testid="duplicate-date-warning-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#5C0A1E]" />
              <div className="min-w-0">
                <h3
                  id="duplicate-date-warning-title"
                  className="font-display text-lg font-bold text-[#5C0A1E]"
                >
                  Duplicate Date Warning
                </h3>
                <p
                  data-testid="duplicate-date-warning-message"
                  className="mt-2 text-sm font-semibold text-[#5C0A1E]"
                >
                  {duplicateDateWarning}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                data-testid="duplicate-date-warning-ok"
                onClick={() => setDuplicateDateWarning(null)}
                className="min-h-[44px] w-full sm:w-auto rounded-xl bg-[#5C0A1E] px-5 py-2.5 text-sm font-bold text-[#FFF8EC] shadow-sm hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Product Warning Dialog */}
      {duplicateProductWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="duplicate-product-warning-title"
          data-testid="duplicate-product-warning-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#5C0A1E]" />
              <div className="min-w-0">
                <h3
                  id="duplicate-product-warning-title"
                  className="font-display text-lg font-bold text-[#5C0A1E]"
                >
                  Duplicate Product Warning
                </h3>
                <p
                  data-testid="duplicate-product-warning-message"
                  className="mt-2 text-sm font-semibold text-[#5C0A1E]"
                >
                  {duplicateProductWarning}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                data-testid="duplicate-product-warning-ok"
                onClick={() => setDuplicateProductWarning(null)}
                className="min-h-[44px] w-full sm:w-auto rounded-xl bg-[#5C0A1E] px-5 py-2.5 text-sm font-bold text-[#FFF8EC] shadow-sm hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
