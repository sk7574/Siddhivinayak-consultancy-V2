import React, {useMemo, useState} from 'react';
import {AlertTriangle, Droplets, Package, Sprout} from 'lucide-react';
import {
  filterAndSortCatalog,
  partitionProductsByCategory,
  sliceCatalogForDisplay,
  type ProductCategory,
  type ProductRecord,
  type ProductSortFilter,
} from '../../utils/productLogic';
import {CatalogItemRow} from './CatalogItemRow';
import {CatalogListControls} from './CatalogListControls';

interface SavedProductsViewProps {
  items: readonly ProductRecord[];
  loading: boolean;
  loadError: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  sortBy: ProductSortFilter;
  onSortChange: (val: ProductSortFilter) => void;
  onEdit: (item: ProductRecord) => void;
  onDelete: (item: ProductRecord) => void;
  selectedCategory?: ProductCategory;
  embedded?: boolean;
  isExpanded?: boolean;
  onToggleExpanded?: () => void;
}

export const SavedProductsView: React.FC<SavedProductsViewProps> = ({
  items,
  loading,
  loadError,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  onEdit,
  onDelete,
  selectedCategory,
  embedded = false,
  isExpanded: controlledExpanded,
  onToggleExpanded,
}) => {
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(false);
  const isExpanded = controlledExpanded ?? uncontrolledExpanded;
  const handleToggleExpanded =
    onToggleExpanded ?? (() => setUncontrolledExpanded((prev) => !prev));

  const filteredItems = useMemo(
    () => filterAndSortCatalog(items, searchQuery, sortBy),
    [items, searchQuery, sortBy]
  );
  const {spray, drip, uncategorized} = useMemo(
    () => partitionProductsByCategory(filteredItems),
    [filteredItems]
  );
  const spraySlice = useMemo(
    () => sliceCatalogForDisplay(spray, isExpanded),
    [spray, isExpanded]
  );
  const dripSlice = useMemo(
    () => sliceCatalogForDisplay(drip, isExpanded),
    [drip, isExpanded]
  );
  const hasSearch = searchQuery.trim().length > 0;
  const showSpray = !selectedCategory || selectedCategory === 'Spray';
  const showDrip = !selectedCategory || selectedCategory === 'Drip';

  const wrapperTagProps = embedded
    ? {className: 'min-w-0'}
    : {
        'aria-labelledby': 'saved-products-heading',
        className:
          'min-w-0 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm',
      };

  const innerContent = (
    <>
      {embedded ? (
        <p data-testid="product-count-label" className="text-xs text-[#2B2118]/70">
          {items.length} {items.length === 1 ? 'product' : 'products'} saved offline
        </p>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-[#E8D5A3]/70 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
              <Package className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="saved-products-heading"
                className="font-display text-lg font-bold text-[#5C0A1E] truncate"
              >
                Saved Products
              </h2>
              <p data-testid="product-count-label" className="text-xs text-[#2B2118]/70">
                {items.length} {items.length === 1 ? 'product' : 'products'} saved offline
              </p>
            </div>
          </div>
        </div>
      )}

      <CatalogListControls
        idPrefix="product"
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        sortBy={sortBy}
        onSortChange={onSortChange}
        searchPlaceholder="Search products by name..."
        accentColor="maroon"
      />

      {loading && (
        <p className="py-8 text-center text-sm text-[#2B2118]/70">Loading products...</p>
      )}

      {!loading && loadError && (
        <p role="alert" className="py-6 text-sm font-medium text-[#5C0A1E]">
          {loadError}
        </p>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="py-8 text-center">
          <p className="text-sm font-medium text-[#2B2118]/80">
            {selectedCategory
              ? `No ${selectedCategory} products saved yet.`
              : 'No products added yet.'}
          </p>
          <p className="mt-1 text-xs text-[#2B2118]/60">
            Use the Add Product form in the Products tab to save your first spray or drip product.
          </p>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <div className="mt-4 space-y-3">
          {uncategorized.length > 0 && (
            <div
              data-testid="category-baki-section"
              className="rounded-2xl border border-[#C9A227] bg-[#FFF8EC]/80 p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E8D5A3] pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#5C0A1E]" />
                  <h3 className="font-display text-base font-bold text-[#5C0A1E]">
                    Category Baki Hai
                  </h3>
                </div>
                <span className="text-xs font-bold text-[#5C0A1E]">
                  {uncategorized.length}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#2B2118]/75">
                Old products without a category. Tap Edit to assign Spray or Drip.
              </p>
              <ul
                data-testid="uncategorized-products-list"
                className="mt-2 divide-y divide-[#E8D5A3]/70"
              >
                {uncategorized.map((item) => (
                  <CatalogItemRow
                    key={item.id}
                    prefix="product"
                    item={item}
                    doseTextColor="text-[#5C0A1E]"
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            </div>
          )}

          {/* Spray Products Section */}
          {showSpray && (
            <div
              data-testid="spray-products-section"
              className="scroll-mt-20 rounded-2xl border border-[#E8D5A3] bg-[#FFF8EC]/40 p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E8D5A3]/80 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Droplets className="h-4 w-4 shrink-0 text-[#5C0A1E]" />
                  <h3 className="font-display text-base font-bold text-[#5C0A1E]">
                    Spray Products
                  </h3>
                </div>
                <span
                  data-testid="spray-count-badge"
                  className="text-xs font-bold text-[#5C0A1E]"
                >
                  {spray.length}
                </span>
              </div>

              {spray.length === 0 ? (
                <p className="py-4 text-xs text-[#2B2118]/65">
                  {hasSearch
                    ? 'No Spray products match your search.'
                    : 'No Spray products saved yet.'}
                </p>
              ) : (
                <>
                  <ul
                    data-testid="spray-products-list"
                    className="mt-2 divide-y divide-[#E8D5A3]/60"
                  >
                    {spraySlice.visibleItems.map((item) => (
                      <CatalogItemRow
                        key={item.id}
                        prefix="product"
                        item={item}
                        doseTextColor="text-[#5C0A1E]"
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    ))}
                  </ul>
                  {spraySlice.canToggle && (
                    <button
                      type="button"
                      data-testid="spray-view-all-button"
                      aria-expanded={spraySlice.isExpanded}
                      onClick={handleToggleExpanded}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2.5 text-sm font-semibold text-[#5C0A1E] transition-colors hover:bg-[#E8D5A3]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
                    >
                      {spraySlice.isExpanded ? 'Show Less' : `View All (${spraySlice.totalCount})`}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Drip Products Section */}
          {showDrip && (
            <div
              data-testid="drip-products-section"
              className="scroll-mt-20 rounded-2xl border border-[#E8D5A3] bg-[#FFF8EC]/40 p-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E8D5A3]/80 pb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Sprout className="h-4 w-4 shrink-0 text-[#0B3D2E]" />
                  <h3 className="font-display text-base font-bold text-[#0B3D2E]">
                    Drip Products
                  </h3>
                </div>
                <span
                  data-testid="drip-count-badge"
                  className="text-xs font-bold text-[#0B3D2E]"
                >
                  {drip.length}
                </span>
              </div>

              {drip.length === 0 ? (
                <p className="py-4 text-xs text-[#2B2118]/65">
                  {hasSearch
                    ? 'No Drip products match your search.'
                    : 'No Drip products saved yet.'}
                </p>
              ) : (
                <>
                  <ul
                    data-testid="drip-products-list"
                    className="mt-2 divide-y divide-[#E8D5A3]/60"
                  >
                    {dripSlice.visibleItems.map((item) => (
                      <CatalogItemRow
                        key={item.id}
                        prefix="product"
                        item={item}
                        doseTextColor="text-[#0B3D2E]"
                        onEdit={onEdit}
                        onDelete={onDelete}
                      />
                    ))}
                  </ul>
                  {dripSlice.canToggle && (
                    <button
                      type="button"
                      data-testid="drip-view-all-button"
                      aria-expanded={dripSlice.isExpanded}
                      onClick={handleToggleExpanded}
                      className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2.5 text-sm font-semibold text-[#0B3D2E] transition-colors hover:bg-[#E8D5A3]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
                    >
                      {dripSlice.isExpanded ? 'Show Less' : `View All (${dripSlice.totalCount})`}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div {...wrapperTagProps}>{innerContent}</div>;
  }
  return <section {...wrapperTagProps}>{innerContent}</section>;
};

interface SavedBasalViewProps {
  items: readonly ProductRecord[];
  loading: boolean;
  loadError: string | null;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  sortBy: ProductSortFilter;
  onSortChange: (val: ProductSortFilter) => void;
  onEdit: (item: ProductRecord) => void;
  onDelete: (item: ProductRecord) => void;
  embedded?: boolean;
  isExpanded?: boolean;
  onToggleExpanded?: () => void;
}

export const SavedBasalView: React.FC<SavedBasalViewProps> = ({
  items,
  loading,
  loadError,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  onEdit,
  onDelete,
  embedded = false,
  isExpanded: controlledExpanded,
  onToggleExpanded,
}) => {
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(false);
  const isExpanded = controlledExpanded ?? uncontrolledExpanded;
  const handleToggleExpanded =
    onToggleExpanded ?? (() => setUncontrolledExpanded((prev) => !prev));

  const filteredItems = useMemo(
    () => filterAndSortCatalog(items, searchQuery, sortBy),
    [items, searchQuery, sortBy]
  );
  const basalSlice = useMemo(
    () => sliceCatalogForDisplay(filteredItems, isExpanded),
    [filteredItems, isExpanded]
  );
  const hasSearch = searchQuery.trim().length > 0;

  const wrapperTagProps = embedded
    ? {className: 'scroll-mt-20 min-w-0'}
    : {
        'aria-labelledby': 'saved-basal-heading',
        className:
          'scroll-mt-20 min-w-0 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm',
      };

  const innerContent = (
    <>
      {embedded ? (
        <p data-testid="basal-count-label" className="text-xs text-[#2B2118]/70">
          {items.length} {items.length === 1 ? 'basal dose' : 'basal doses'} saved offline
        </p>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-[#E8D5A3]/70 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
              <Sprout className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="saved-basal-heading"
                className="font-display text-lg font-bold text-[#0B3D2E] truncate"
              >
                Saved Basal Doses
              </h2>
              <p data-testid="basal-count-label" className="text-xs text-[#2B2118]/70">
                {items.length} {items.length === 1 ? 'basal dose' : 'basal doses'} saved offline
              </p>
            </div>
          </div>
        </div>
      )}

      <CatalogListControls
        idPrefix="basal"
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        sortBy={sortBy}
        onSortChange={onSortChange}
        searchPlaceholder="Search basal doses by name..."
        accentColor="emerald"
      />

      {loading && (
        <p className="py-8 text-center text-sm text-[#2B2118]/70">Loading basal doses...</p>
      )}

      {!loading && loadError && (
        <p role="alert" className="py-6 text-sm font-medium text-[#5C0A1E]">
          {loadError}
        </p>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="py-8 text-center">
          <p className="text-sm font-medium text-[#2B2118]/80">No basal doses added yet.</p>
          <p className="mt-1 text-xs text-[#2B2118]/60">
            Basal doses stay separate from spray and drip products.
          </p>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && filteredItems.length === 0 && hasSearch && (
        <p className="py-6 text-center text-xs text-[#2B2118]/65">
          No basal doses match your search.
        </p>
      )}

      {!loading && !loadError && filteredItems.length > 0 && (
        <>
          <ul data-testid="basal-list" className="mt-4 divide-y divide-[#E8D5A3]/60">
            {basalSlice.visibleItems.map((item) => (
              <CatalogItemRow
                key={item.id}
                prefix="basal"
                item={item}
                doseTextColor="text-[#0B3D2E]"
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </ul>
          {basalSlice.canToggle && (
            <button
              type="button"
              data-testid="basal-view-all-button"
              aria-expanded={basalSlice.isExpanded}
              onClick={handleToggleExpanded}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2.5 text-sm font-semibold text-[#0B3D2E] transition-colors hover:bg-[#E8D5A3]/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
            >
              {basalSlice.isExpanded ? 'Show Less' : `View All (${basalSlice.totalCount})`}
            </button>
          )}
        </>
      )}
    </>
  );

  if (embedded) {
    return <div {...wrapperTagProps}>{innerContent}</div>;
  }
  return <section {...wrapperTagProps}>{innerContent}</section>;
};
