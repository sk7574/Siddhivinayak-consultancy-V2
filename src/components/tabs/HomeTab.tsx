import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {FileText, History} from 'lucide-react';
import {
  DATA_UPDATED_EVENT,
  getAllBasalDoses,
  getAllHistory,
  getAllProducts,
  loadActiveScheduleDraft,
} from '../../db/storage';
import type {MainTab} from '../../types/navigation';
import type {HistoryRecord} from '../../utils/historyLogic';
import {
  computeHomeDashboardStats,
  formatWelcomeDate,
} from '../../utils/homeDashboardLogic';
import type {ProductImportCategory} from '../../utils/productImportLogic';
import type {ProductRecord} from '../../utils/productLogic';
import type {ScheduleDraft} from '../../utils/scheduleLogic';
import {
  SavedCatalogSection,
  type ImportLandingState,
} from '../products/SavedCatalogSection';
import {ProductImportManager} from '../settings/ProductImportManager';

interface HomeTabProps {
  username: string;
  onNavigate: (tab: MainTab) => void;
  importLanding?: ImportLandingState | null;
  onDismissImportLanding?: () => void;
  onProductImportCompleted?: (result: {
    category: ProductImportCategory;
    message: string;
  }) => void;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  onNavigate,
  importLanding = null,
  onDismissImportLanding,
  onProductImportCompleted,
}) => {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basalDoses, setBasalDoses] = useState<ProductRecord[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [activeDraft, setActiveDraft] = useState<ScheduleDraft | null>(() =>
    loadActiveScheduleDraft()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadDashboardData = useCallback(async () => {
    try {
      const [loadedProducts, loadedBasalDoses, loadedHistory] = await Promise.all([
        getAllProducts(),
        getAllBasalDoses(),
        getAllHistory(),
      ]);
      setProducts(loadedProducts);
      setBasalDoses(loadedBasalDoses);
      setHistory(loadedHistory);
      setActiveDraft(loadActiveScheduleDraft());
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

    window.addEventListener(DATA_UPDATED_EVENT, handleDataUpdated);
    window.addEventListener('focus', handleDataUpdated);
    window.addEventListener('storage', handleDataUpdated);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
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
    </div>
  );
};
