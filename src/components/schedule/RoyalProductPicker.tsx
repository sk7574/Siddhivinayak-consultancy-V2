import React, {useEffect, useState} from 'react';
import {Check, ChevronDown, Plus, Search, X} from 'lucide-react';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  filterAndSortCatalog,
  formatSmartDose,
  getDoseBasisMeta,
  type ProductRecord,
  type ProductSortFilter,
} from '../../utils/productLogic';
import {
  getScheduleCategoryLabel,
  isProductInSelectedLines,
  type ScheduleCategory,
  type ScheduleLineItem,
} from '../../utils/scheduleLogic';

interface RoyalProductPickerProps {
  category: ScheduleCategory;
  strictProducts: readonly ProductRecord[];
  selectedItems?: readonly ScheduleLineItem[];
  loading: boolean;
  triggerLabel: string;
  triggerAriaLabel: string;
  onSelect: (product: ProductRecord) => void;
}

const SORT_OPTIONS: ReadonlyArray<{value: ProductSortFilter; label: string}> = [
  {value: 'az', label: 'A-Z'},
  {value: 'za', label: 'Z-A'},
  {value: 'recent_added', label: 'Recently Added'},
  {value: 'recent_used', label: 'Recently Used'},
];

export const RoyalProductPicker: React.FC<RoyalProductPickerProps> = ({
  category,
  strictProducts,
  selectedItems = [],
  loading,
  triggerLabel,
  triggerAriaLabel,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProductSortFilter>('recent_added');

  useBackNavigationLayer(open, () => setOpen(false));

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
    }
  }, [open]);

  const categoryLabel = getScheduleCategoryLabel(category);
  const basisMeta = getDoseBasisMeta(category);
  const isSpray = category === 'spray';
  const filteredProducts = filterAndSortCatalog(strictProducts, searchQuery, sortBy);

  const handleOpen = () => {
    if (loading) return;
    setSearchQuery('');
    setOpen(true);
  };

  const handlePick = (product: ProductRecord) => {
    onSelect(product);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        data-testid="royal-picker-trigger"
        aria-label={triggerAriaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={loading}
        onClick={handleOpen}
        className="flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border-2 border-[#5C0A1E]/40 bg-[#FFF8EC] px-3.5 py-2.5 text-left text-sm font-semibold text-[#2B2118] shadow-sm transition-colors hover:border-[#5C0A1E] hover:bg-[#FFFFFF] focus:border-[#5C0A1E] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/50 disabled:opacity-60"
      >
        <span className="truncate">
          {loading
            ? `Loading ${categoryLabel} items...`
            : strictProducts.length === 0
              ? `No ${categoryLabel} items saved yet (add in Products tab)`
              : triggerLabel}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[#5C0A1E]" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Select ${categoryLabel}`}
          data-testid="royal-product-picker-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] shadow-2xl">
            {/* Royal Header */}
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#C9A227] bg-[#5C0A1E] px-4 py-3.5 text-[#FFF8EC]">
              <div className="min-w-0">
                <h4 className="font-display text-base sm:text-lg font-bold truncate">
                  Select {categoryLabel}
                </h4>
                <p className="text-xs text-[#E8D5A3]">
                  Showing only {categoryLabel} items ({strictProducts.length})
                  {basisMeta ? ` · ${basisMeta.doseBasisLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close selection box"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8D5A3]/40 text-[#E8D5A3] hover:bg-[#FFFFFF]/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Live Search + Filters Top Bar */}
            <div className="space-y-2.5 border-b border-[#E8D5A3] bg-[#FFF8EC] p-3.5 sm:p-4">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C0A1E]/65"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  autoFocus
                  data-testid="picker-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${categoryLabel} by name...`}
                  aria-label={`Search ${categoryLabel} by name`}
                  className="min-h-[44px] w-full rounded-xl border border-[#5C0A1E]/40 bg-[#FFFFFF] py-2 pl-10 pr-10 text-sm text-[#2B2118] placeholder:text-[#2B2118]/45 focus:border-[#5C0A1E] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/45"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C0A1E]/70 hover:bg-[#E8D5A3]/40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Filter category products"
                className="flex flex-wrap gap-1.5"
              >
                {SORT_OPTIONS.map((option) => {
                  const active = sortBy === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-testid={`picker-filter-${option.value}`}
                      aria-pressed={active}
                      onClick={() => setSortBy(option.value)}
                      className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#5C0A1E] bg-[#5C0A1E] text-[#FFF8EC]'
                          : 'border-[#E8D5A3] bg-[#FFFFFF] text-[#2B2118] hover:border-[#C9A227] hover:bg-[#E8D5A3]/30'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Strictly Filtered Product List */}
            <div className="flex-1 overflow-y-auto bg-[#FFF8EC] p-3 sm:p-4">
              {filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-[#E8D5A3] bg-[#FFFFFF] p-6 text-center">
                  <p className="text-sm font-semibold text-[#5C0A1E]">
                    {strictProducts.length === 0
                      ? `No ${categoryLabel} items added yet.`
                      : `No ${categoryLabel} items match "${searchQuery.trim()}".`}
                  </p>
                  <p className="mt-1 text-xs text-[#2B2118]/70">
                    {strictProducts.length === 0
                      ? `Add ${categoryLabel} items in the Products tab first.`
                      : `Only ${categoryLabel} category items appear here.`}
                  </p>
                </div>
              ) : (
                <ul data-testid="picker-options-list" className="space-y-2">
                  {filteredProducts.map((product) => {
                    const doseText = formatSmartDose(product.doseValue, product.formulation);
                    const alreadyAdded = isProductInSelectedLines(product, selectedItems);
                    return (
                      <li key={product.id}>
                        <button
                          type="button"
                          data-testid="picker-option-item"
                          data-already-selected={alreadyAdded ? 'true' : 'false'}
                          onClick={() => handlePick(product)}
                          className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus:border-[#5C0A1E] focus:outline-none ${
                            alreadyAdded
                              ? 'border-[#0B3D2E]/35 bg-[#0B3D2E]/8 text-[#2B2118]/70 hover:border-[#5C0A1E]/60'
                              : 'border-[#E8D5A3] bg-[#FFFFFF] hover:border-[#5C0A1E] hover:bg-[#FFF8EC]'
                          }`}
                        >
                          <span className="min-w-0 flex-1 text-sm font-semibold text-[#2B2118]">
                            {product.name}
                            {doseText ? ' - ' : ''}
                            {doseText && (
                              <span
                                className={`font-bold tabular-nums ${
                                  isSpray ? 'text-[#5C0A1E]' : 'text-[#0B3D2E]'
                                }`}
                              >
                                {doseText}
                              </span>
                            )}
                            {doseText && basisMeta && (
                              <span className="ml-1 text-xs font-normal text-[#2B2118]/65">
                                {basisMeta.shortSlashSuffix}
                              </span>
                            )}
                          </span>
                          {alreadyAdded ? (
                            <span
                              data-testid="picker-option-added-badge"
                              className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#0B3D2E]"
                            >
                              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>Added</span>
                            </span>
                          ) : (
                            <Plus className="h-4 w-4 shrink-0 text-[#C9A227]" aria-hidden="true" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
