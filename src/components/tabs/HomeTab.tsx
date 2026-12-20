import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertTriangle, ChevronRight, Download, FileText, History, Users} from 'lucide-react';
import {
  DATA_UPDATED_EVENT,
  getAllBasalDoses,
  getAllContacts,
  getAllHistory,
  getAllProducts,
  getBackupReminderSnoozeUntil,
  getLastBackupAt,
  loadActiveScheduleDraft,
  snoozeBackupReminderForOneDay,
} from '../../db/storage';
import type {MainTab} from '../../types/navigation';
import {exportAndSaveDeviceBackup} from '../../utils/backupExport';
import {evaluateHomeBackupReminder} from '../../utils/backupLogic';
import type {ContactRecord} from '../../utils/contactLogic';
import type {HistoryRecord} from '../../utils/historyLogic';
import {
  computeHomeDashboardStats,
  formatWelcomeDate,
} from '../../utils/homeDashboardLogic';
import type {ProductImportCategory} from '../../utils/productImportLogic';
import type {ProductRecord} from '../../utils/productLogic';
import type {ScheduleDraft} from '../../utils/scheduleLogic';
import {showErrorToast, showSuccessToast} from '../../utils/toast';
import {ContactImportManager} from '../contacts/ContactImportManager';
import {
  SavedCatalogSection,
  type ImportLandingState,
} from '../products/SavedCatalogSection';
import {ProductImportManager} from '../settings/ProductImportManager';

interface HomeTabProps {
  username: string;
  onNavigate: (tab: MainTab) => void;
  onOpenContacts: () => void;
  importLanding?: ImportLandingState | null;
  onDismissImportLanding?: () => void;
  onProductImportCompleted?: (result: {
    category: ProductImportCategory;
    message: string;
  }) => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  onNavigate,
  onOpenContacts,
  importLanding = null,
  onDismissImportLanding,
  onProductImportCompleted,
}) => {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basalDoses, setBasalDoses] = useState<ProductRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [activeDraft, setActiveDraft] = useState<ScheduleDraft | null>(() =>
    loadActiveScheduleDraft()
  );
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(() =>
    getBackupReminderSnoozeUntil()
  );
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      const [
        loadedProducts,
        loadedBasalDoses,
        loadedHistory,
        loadedContacts,
        loadedLastBackupAt,
      ] = await Promise.all([
        getAllProducts(),
        getAllBasalDoses(),
        getAllHistory(),
        getAllContacts(),
        getLastBackupAt(),
      ]);
      setProducts(loadedProducts);
      setBasalDoses(loadedBasalDoses);
      setHistory(loadedHistory);
      setContacts(loadedContacts);
      setActiveDraft(loadActiveScheduleDraft());
      setLastBackupAt(loadedLastBackupAt);
      setSnoozedUntil(getBackupReminderSnoozeUntil());
      setNowMs(Date.now());
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboardData();

    const handleDataUpdated = () => {
      void loadDashboardData();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadDashboardData();
      }
    };
    const clockInterval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    window.addEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    window.addEventListener('focus', handleDataUpdated);
    window.addEventListener('storage', handleDataUpdated);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(clockInterval);
      window.removeEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
      window.removeEventListener('focus', handleDataUpdated);
      window.removeEventListener('storage', handleDataUpdated);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadDashboardData]);

  const stats = useMemo(
    () => computeHomeDashboardStats(products, basalDoses, history, nowMs, activeDraft),
    [products, basalDoses, history, nowMs, activeDraft]
  );

  const backupReminder = useMemo(() => {
    if (loadingCatalog || loadError) {
      return {
        shouldShow: false,
        title: '',
        message: '',
        daysSinceBackup: null,
      };
    }

    const hasData =
      products.length > 0 ||
      basalDoses.length > 0 ||
      history.length > 0 ||
      contacts.length > 0;
    return evaluateHomeBackupReminder({
      hasData,
      lastBackupAt,
      snoozedUntil,
      nowMs,
    });
  }, [loadingCatalog, loadError, products.length, basalDoses.length, history.length, contacts.length, lastBackupAt, snoozedUntil, nowMs]);

  const handleBackupNow = useCallback(async () => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    try {
      const {payload, toastMessage} = await exportAndSaveDeviceBackup();
      setLastBackupAt(payload.lastBackupAt);
      setSnoozedUntil(null);
      setNowMs(Date.now());
      showSuccessToast(toastMessage);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to export backup file.';
      showErrorToast(message);
    } finally {
      setIsExportingBackup(false);
    }
  }, [isExportingBackup]);

  const handleRemindTomorrow = useCallback(() => {
    const until = snoozeBackupReminderForOneDay(Date.now());
    setSnoozedUntil(until);
    setNowMs(Date.now());
  }, []);

  const welcomeDateLabel = useMemo(() => formatWelcomeDate(nowMs), [nowMs]);

  return (
    <div className="px-4 space-y-3">
      {/* Royal Welcome Banner */}
      <section
        aria-label="Welcome banner"
        data-testid="home-welcome-banner"
        className="rounded-2xl border-2 border-[#C9A227] bg-[#5C0A1E] px-5 py-5 sm:px-7 sm:py-6 text-[#FFF8EC] shadow-sm"
      >
        <p
          data-testid="home-welcome-date"
          className="text-xs sm:text-sm font-semibold tracking-wide text-[#E8D5A3]"
        >
          {welcomeDateLabel}
        </p>
        <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold leading-tight text-[#FFF8EC] text-balance">
          Welcome to Siddhivinayak Agri Consultancy
        </h2>
        <div
          aria-hidden="true"
          className="mt-3.5 h-0.5 w-20 bg-[#C9A227]"
        />
      </section>

      {backupReminder.shouldShow && (
        <section
          role="region"
          aria-label="Backup Pending"
          data-testid="home-backup-reminder-banner"
          className="rounded-2xl border-2 border-[#C9A227] bg-[#FFF8EC] p-4 sm:p-5 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#5C0A1E]">
                {backupReminder.title}
              </h3>
              <p
                data-testid="home-backup-reminder-message"
                className="mt-1 text-sm font-medium leading-relaxed text-[#2B2118]"
              >
                {backupReminder.message}
              </p>

              <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="home-backup-now-btn"
                  onClick={() => void handleBackupNow()}
                  disabled={isExportingBackup}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{isExportingBackup ? 'Backing Up...' : 'Backup Now'}</span>
                </button>

                <button
                  type="button"
                  data-testid="home-remind-tomorrow-btn"
                  onClick={handleRemindTomorrow}
                  disabled={isExportingBackup}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#5C0A1E]/40 bg-[#FFFFFF] px-4 py-2 text-sm font-semibold text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E] hover:text-[#FFF8EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] disabled:opacity-50 whitespace-nowrap"
                >
                  Remind Tomorrow
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[#5C0A1E]/30 bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#5C0A1E]"
        >
          Unable to read local database records. Displaying zero values.
        </div>
      )}

      {/* Product Catalog KPI Cards */}
      <section aria-label="Product statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Total Products</p>
          <p
            data-testid="stat-total-products"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#5C0A1E]"
          >
            {stats.totalProducts}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Spray Products</p>
          <p
            data-testid="stat-spray-products"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#5C0A1E]"
          >
            {stats.sprayProductsCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Drip Products</p>
          <p
            data-testid="stat-drip-products"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#0B3D2E]"
          >
            {stats.dripProductsCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Basal Dose</p>
          <p
            data-testid="stat-basal-products"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#7A5C08]"
          >
            {stats.basalProductsCount}
          </p>
        </div>
      </section>

      {/* Schedules & Farmers KPI Cards */}
      <section aria-label="Schedule and farmer statistics" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Total Schedules Shared</p>
          <p
            data-testid="stat-total-schedules"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#5C0A1E]"
          >
            {stats.totalSchedulesShared}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">This Month Schedules</p>
          <p
            data-testid="stat-month-schedules"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#0B3D2E]"
          >
            {stats.thisMonthSchedulesCount}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4">
          <p className="text-xs font-semibold text-[#2B2118]/70">Total Farmers</p>
          <p
            data-testid="stat-total-farmers"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#2B2118]"
          >
            {stats.totalFarmersCount}
          </p>
        </div>
      </section>

      {/* History & Drafts KPI Cards */}
      <section aria-label="History and draft statistics" className="grid grid-cols-2 gap-3">
        <button
          type="button"
          data-testid="stat-card-history"
          onClick={() => onNavigate('history')}
          className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4 text-left transition-colors hover:border-[#C9A227] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#2B2118]/70">History</span>
            <History className="h-4 w-4 shrink-0 text-[#5C0A1E]/75" aria-hidden="true" />
          </div>
          <p
            data-testid="stat-history-count"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#5C0A1E]"
          >
            {stats.historyCount}
          </p>
        </button>

        <button
          type="button"
          data-testid="stat-card-drafts"
          onClick={() => onNavigate('schedule')}
          className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-3.5 sm:p-4 text-left transition-colors hover:border-[#C9A227] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#2B2118]/70">Drafts</span>
            <FileText className="h-4 w-4 shrink-0 text-[#0B3D2E]/75" aria-hidden="true" />
          </div>
          <p
            data-testid="stat-drafts-count"
            className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tabular-nums text-[#0B3D2E]"
          >
            {stats.draftsCount}
          </p>
        </button>
      </section>

      <SavedCatalogSection
        products={products}
        basalDoses={basalDoses}
        loading={loadingCatalog}
        loadError={loadError ? 'Unable to load saved items from device storage.' : null}
        importLanding={importLanding}
        onDismissImportLanding={onDismissImportLanding}
        onProductsChanged={setProducts}
        onBasalDosesChanged={setBasalDoses}
      />

      <ProductImportManager onImportCompleted={onProductImportCompleted} />

      <ContactImportManager />

      <section
        aria-labelledby="view-contacts-heading"
        data-testid="view-contacts-section"
        className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="view-contacts-heading"
                className="font-display text-xl font-bold text-[#5C0A1E]"
              >
                Farmer Contacts
              </h2>
              <p className="text-xs sm:text-sm text-[#2B2118]/75">
                {contacts.length === 0
                  ? 'No saved contacts yet. Add or import farmer contacts to view them here.'
                  : `${contacts.length} saved farmer ${contacts.length === 1 ? 'contact' : 'contacts'} available offline.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="view-contacts-button"
            onClick={onOpenContacts}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] shadow-sm transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] whitespace-nowrap"
          >
            <span>View Contacts ({contacts.length})</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
};
