import type {HistoryRecord} from './historyLogic';
import type {ProductRecord} from './productLogic';
import {
  getSavedCategoriesInOrder,
  hasScheduleCategoryProgress,
  type ScheduleDraft,
} from './scheduleLogic';

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface HomeDashboardStats {
  totalProducts: number;
  sprayProductsCount: number;
  dripProductsCount: number;
  basalProductsCount: number;
  totalSchedulesShared: number;
  thisMonthSchedulesCount: number;
  totalFarmersCount: number;
  historyCount: number;
  draftsCount: number;
}

export function hasActiveDraftContent(draft: ScheduleDraft | null): boolean {
  if (!draft) return false;
  if (draft.farmerName.trim().length > 0) return true;
  if (draft.category !== null) return true;
  if (getSavedCategoriesInOrder(draft).length > 0) return true;
  if (hasScheduleCategoryProgress(draft)) return true;
  return false;
}

export function formatWelcomeDate(now: number | Date = new Date()): string {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) return '';
  const weekday = WEEKDAYS_FULL[d.getDay()];
  const day = d.getDate();
  const month = MONTHS_FULL[d.getMonth()];
  const year = d.getFullYear();
  return `${weekday}, ${day} ${month} ${year}`;
}

export function computeHomeDashboardStats(
  products: readonly ProductRecord[],
  basalDoses: readonly ProductRecord[],
  history: readonly HistoryRecord[],
  now: number = Date.now(),
  activeDraft: ScheduleDraft | null = null
): HomeDashboardStats {
  const sprayProductsCount = products.filter((p) => p.category === 'Spray').length;
  const dripProductsCount = products.filter((p) => p.category === 'Drip').length;
  const basalProductsCount = basalDoses.length;
  const totalProducts = products.length + basalDoses.length;

  const nowDate = new Date(now);
  const currentYear = nowDate.getFullYear();
  const currentMonth = nowDate.getMonth();

  let thisMonthSchedulesCount = 0;
  const farmerSet = new Set<string>();

  for (const item of history) {
    const sharedDate = new Date(item.sharedAt);
    if (!Number.isNaN(sharedDate.getTime())) {
      if (
        sharedDate.getFullYear() === currentYear &&
        sharedDate.getMonth() === currentMonth
      ) {
        thisMonthSchedulesCount += 1;
      }
    }

    const normalizedFarmer = item.farmerName.trim().toLowerCase();
    if (normalizedFarmer.length > 0) {
      farmerSet.add(normalizedFarmer);
    }
  }

  return {
    totalProducts,
    sprayProductsCount,
    dripProductsCount,
    basalProductsCount,
    totalSchedulesShared: history.length,
    thisMonthSchedulesCount,
    totalFarmersCount: farmerSet.size,
    historyCount: history.length,
    draftsCount: hasActiveDraftContent(activeDraft) ? 1 : 0,
  };
}
