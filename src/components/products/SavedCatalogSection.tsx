import React, {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Droplets, Package, Sprout, X} from 'lucide-react';
import {
  deleteBasalDose,
  deleteProduct,
  updateBasalDose,
  updateProduct,
} from '../../db/storage';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import type {ProductImportCategory} from '../../utils/productImportLogic';
import {
  CATEGORY_REQUIRED_ERROR_MESSAGE,
  DOSE_VALUE_ERROR_MESSAGE,
  buildDuplicateProductNameMessage,
  findDuplicateCatalogItemByName,
  formatSmartDose,
  isValidPositiveDoseRaw,
  validateProductInput,
  type FormulationType,
  type ProductCategory,
  type ProductRecord,
  type ProductSortFilter,
} from '../../utils/productLogic';
import {
  formatProductDeleteToast,
  formatProductUpdateToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';
import {CatalogFormFields} from './CatalogFormFields';
import {SavedBasalView, SavedProductsView} from './SavedCatalogViews';

type SavedListSubTab = 'products' | 'basal';

export interface ImportLandingState {
  category: ProductImportCategory;
  message: string;
  token: number;
}

interface EditingState {
  kind: SavedListSubTab;
  item: ProductRecord;
}

interface DeletingState {
  kind: SavedListSubTab;
  item: ProductRecord;
}

interface SavedCatalogSectionProps {
  products: ProductRecord[];
  basalDoses: ProductRecord[];
  loading: boolean;
  loadError: string | null;
  importLanding?: ImportLandingState | null;
  onDismissImportLanding?: () => void;
  onProductsChanged: (updater: (prev: ProductRecord[]) => ProductRecord[]) => void;
  onBasalDosesChanged: (updater: (prev: ProductRecord[]) => ProductRecord[]) => void;
}

export const SavedCatalogSection: React.FC<SavedCatalogSectionProps> = ({
  products,
  basalDoses,
  loading,
  loadError,
  importLanding = null,
  onDismissImportLanding,
  onProductsChanged,
  onBasalDosesChanged,
}) => {
  const sectionContainerRef = useRef<HTMLElement | null>(null);
  const lastHandledImportTokenRef = useRef<number | null>(importLanding ? importLanding.token : null);

  // Default selection when Home opens: Saved Products -> Spray
  const [savedSubTab, setSavedSubTab] = useState<SavedListSubTab>(
    importLanding?.category === 'basal' ? 'basal' : 'products'
  );
  const [selectedProductCategory, setSelectedProductCategory] = useState<ProductCategory>(
    importLanding?.category === 'drip' ? 'Drip' : 'Spray'
  );
  const [isListExpanded, setIsListExpanded] = useState<boolean>(() => Boolean(importLanding));

  // Saved list search & sort filters
  const [productSearch, setProductSearch] = useState('');
  const [productSort, setProductSort] = useState<ProductSortFilter>('recent_added');
  const [basalSearch, setBasalSearch] = useState('');
  const [basalSort, setBasalSort] = useState<ProductSortFilter>('recent_added');

  // Edit modal state
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [editCategory, setEditCategory] = useState<ProductCategory | null>(null);
  const [editName, setEditName] = useState('');
  const [editDoseRaw, setEditDoseRaw] = useState('');
  const [editFormulation, setEditFormulation] = useState<FormulationType>('Powder');
  const [editInfo, setEditInfo] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editDoseError, setEditDoseError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Delete modal state
  const [deleting, setDeleting] = useState<DeletingState | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  // Duplicate product name warning modal state
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  useBackNavigationLayer(editing !== null, () => {
    if (!editSaving) setEditing(null);
  });
  useBackNavigationLayer(deleting !== null, () => {
    if (!deletePending) setDeleting(null);
  });
  useBackNavigationLayer(duplicateWarning !== null, () => {
    setDuplicateWarning(null);
  });

  useLayoutEffect(() => {
    if (!importLanding) {
      lastHandledImportTokenRef.current = null;
      return;
    }

    if (lastHandledImportTokenRef.current !== importLanding.token) {
      lastHandledImportTokenRef.current = importLanding.token;
      if (importLanding.category === 'basal') {
        setSavedSubTab('basal');
      } else {
        setSavedSubTab('products');
        setSelectedProductCategory(importLanding.category === 'drip' ? 'Drip' : 'Spray');
      }
      setIsListExpanded(true);
    }

    if (loading) return;
    const container = sectionContainerRef.current;
    if (!container) return;
    const targetEl =
      container.querySelector<HTMLElement>('[data-testid="products-import-result-banner"]') ??
      container;
    const headerEl = document.querySelector<HTMLElement>('[data-testid="app-header"]');
    const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 56;
    const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
    window.scrollTo({top: Math.max(0, targetTop), behavior: 'auto'});
  }, [importLanding, loading]);

  const handleToggleListExpanded = useCallback(() => {
    setIsListExpanded((prev) => {
      const next = !prev;
      if (!next) {
        const container = sectionContainerRef.current;
        if (container) {
          const headerEl = document.querySelector<HTMLElement>('[data-testid="app-header"]');
          const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 56;
          const rect = container.getBoundingClientRect();
          if (rect.top < headerHeight) {
            const targetTop = rect.top + window.scrollY - headerHeight - 12;
            window.scrollTo({top: Math.max(0, targetTop), behavior: 'auto'});
          }
        }
      }
      return next;
    });
  }, []);

  const openEditModal = useCallback((kind: SavedListSubTab, item: ProductRecord) => {
    setEditing({kind, item});
    setEditCategory(
      kind === 'products' && (item.category === 'Spray' || item.category === 'Drip')
        ? item.category
        : null
    );
    setEditName(item.name);
    setEditDoseRaw(String(item.doseValue));
    setEditFormulation(item.formulation);
    setEditInfo(item.information);
    setEditError(null);
    setEditDoseError(null);
  }, []);

  const handleEditProduct = useCallback(
    (item: ProductRecord) => openEditModal('products', item),
    [openEditModal]
  );

  const handleEditBasal = useCallback(
    (item: ProductRecord) => openEditModal('basal', item),
    [openEditModal]
  );

  const handleDeleteProduct = useCallback((item: ProductRecord) => {
    setDeleteError(null);
    setDeleting({kind: 'products', item});
  }, []);

  const handleDeleteBasal = useCallback((item: ProductRecord) => {
    setDeleteError(null);
    setDeleting({kind: 'basal', item});
  }, []);

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    const isProduct = editing.kind === 'products';
    setEditError(null);
    setEditDoseError(null);
    const validated = validateProductInput(
      {
        name: editName,
        doseRaw: editDoseRaw,
        formulation: editFormulation,
        information: editInfo,
        category: isProduct ? editCategory : null,
      },
      {requireCategory: isProduct}
    );

    if (!validated.ok) {
      if (validated.field === 'dose') {
        setEditDoseError(validated.error);
      } else {
        setEditError(validated.error);
        if (!isValidPositiveDoseRaw(editDoseRaw)) {
          setEditDoseError(DOSE_VALUE_ERROR_MESSAGE);
        }
      }
      return;
    }

    if (isProduct) {
      if (
        validated.category &&
        findDuplicateCatalogItemByName(products, validated.name, {
          category: validated.category,
          excludeId: editing.item.id,
        })
      ) {
        setDuplicateWarning(buildDuplicateProductNameMessage(validated.category));
        return;
      }
    } else if (
      findDuplicateCatalogItemByName(basalDoses, validated.name, {
        excludeId: editing.item.id,
      })
    ) {
      setDuplicateWarning(buildDuplicateProductNameMessage('Basal Dose'));
      return;
    }

    setEditSaving(true);
    try {
      if (isProduct) {
        const updated = await updateProduct(editing.item, {
          name: validated.name,
          doseValue: validated.doseValue,
          formulation: validated.formulation,
          information: validated.information,
          category: validated.category,
        });
        onProductsChanged((prev) =>
          prev.map((entry) => (entry.id === updated.id ? updated : entry))
        );
        showSuccessToast(formatProductUpdateToast(updated.name));
      } else {
        const updated = await updateBasalDose(editing.item, {
          name: validated.name,
          doseValue: validated.doseValue,
          formulation: validated.formulation,
          information: validated.information,
        });
        onBasalDosesChanged((prev) =>
          prev.map((entry) => (entry.id === updated.id ? updated : entry))
        );
        showSuccessToast(formatProductUpdateToast(updated.name));
      }
      setEditing(null);
    } catch {
      const errMsg = `Failed to update ${isProduct ? 'product' : 'basal dose'} in IndexedDB.`;
      setEditError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setDeleteError(null);
    setDeletePending(true);
    try {
      if (deleting.kind === 'products') {
        await deleteProduct(deleting.item.id);
        onProductsChanged((prev) => prev.filter((entry) => entry.id !== deleting.item.id));
      } else {
        await deleteBasalDose(deleting.item.id);
        onBasalDosesChanged((prev) => prev.filter((entry) => entry.id !== deleting.item.id));
      }
      const deletedName = deleting.item.name;
      setDeleting(null);
      showSuccessToast(formatProductDeleteToast(deletedName));
    } catch {
      const errMsg = `Failed to delete ${deleting.kind === 'products' ? 'product' : 'basal dose'}.`;
      setDeleteError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setDeletePending(false);
    }
  };

  return (
    <>
      <section
        ref={sectionContainerRef}
        aria-labelledby="home-saved-products-heading"
        data-testid="home-saved-products-section"
        className="scroll-mt-20 min-w-0 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm space-y-4"
      >
        {/* Section Header */}
        <div className="flex items-center gap-3 border-b border-[#E8D5A3]/70 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="home-saved-products-heading"
              className="font-display text-lg font-bold text-[#5C0A1E] truncate"
            >
              Saved Products
            </h2>
            <p className="text-xs text-[#2B2118]/70">
              Browse, edit, or delete saved products and basal doses
            </p>
          </div>
        </div>

        {/* Post-import Result Message */}
        {importLanding && (
          <div
            role="status"
            data-testid="products-import-result-banner"
            className="scroll-mt-20 flex items-start justify-between gap-2.5 rounded-2xl border border-[#0B3D2E]/30 bg-[#0B3D2E]/10 px-4 py-3 text-sm font-semibold text-[#0B3D2E]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{importLanding.message}</span>
            </div>
            {onDismissImportLanding && (
              <button
                type="button"
                onClick={onDismissImportLanding}
                aria-label="Dismiss import notice"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#0B3D2E]/70 hover:bg-[#0B3D2E]/15"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* 2 Main Options: Saved Products vs Saved Basal Dose */}
        <div
          role="tablist"
          aria-label="Saved catalog lists"
          className="grid grid-cols-2 gap-2"
        >
          <button
            type="button"
            role="tab"
            data-testid="saved-products-subtab"
            aria-selected={savedSubTab === 'products'}
            onClick={() => {
              if (savedSubTab !== 'products') {
                setSavedSubTab('products');
                setIsListExpanded(false);
              }
            }}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              savedSubTab === 'products'
                ? 'bg-[#5C0A1E] text-[#FFF8EC]'
                : 'bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
            }`}
          >
            <Package className="h-4 w-4 shrink-0" />
            <span>Saved Products ({products.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="saved-basal-subtab"
            aria-selected={savedSubTab === 'basal'}
            onClick={() => {
              if (savedSubTab !== 'basal') {
                setSavedSubTab('basal');
                setIsListExpanded(false);
              }
            }}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              savedSubTab === 'basal'
                ? 'bg-[#0B3D2E] text-[#FFF8EC]'
                : 'bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
            }`}
          >
            <Sprout className="h-4 w-4 shrink-0" />
            <span>Saved Basal Dose ({basalDoses.length})</span>
          </button>
        </div>

        {/* Active View */}
        {savedSubTab === 'products' ? (
          <div className="space-y-4">
            {/* Spray / Drip Sub-Options (same style as CatalogFormFields category selector) */}
            <div
              className="grid grid-cols-2 gap-2"
              role="group"
              aria-label="Saved products category"
            >
              <button
                type="button"
                data-testid="saved-category-spray"
                aria-pressed={selectedProductCategory === 'Spray'}
                onClick={() => {
                  if (selectedProductCategory !== 'Spray') {
                    setSelectedProductCategory('Spray');
                    setIsListExpanded(false);
                  }
                }}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                  selectedProductCategory === 'Spray'
                    ? 'border-[#5C0A1E] bg-[#5C0A1E] text-[#FFF8EC] shadow-sm'
                    : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
                }`}
              >
                <Droplets className="h-4 w-4 shrink-0" />
                <span>Spray</span>
              </button>
              <button
                type="button"
                data-testid="saved-category-drip"
                aria-pressed={selectedProductCategory === 'Drip'}
                onClick={() => {
                  if (selectedProductCategory !== 'Drip') {
                    setSelectedProductCategory('Drip');
                    setIsListExpanded(false);
                  }
                }}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                  selectedProductCategory === 'Drip'
                    ? 'border-[#0B3D2E] bg-[#0B3D2E] text-[#FFF8EC] shadow-sm'
                    : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
                }`}
              >
                <Sprout className="h-4 w-4 shrink-0" />
                <span>Drip</span>
              </button>
            </div>

            <SavedProductsView
              embedded
              selectedCategory={selectedProductCategory}
              items={products}
              loading={loading}
              loadError={loadError}
              searchQuery={productSearch}
              onSearchChange={setProductSearch}
              sortBy={productSort}
              onSortChange={setProductSort}
              isExpanded={isListExpanded}
              onToggleExpanded={handleToggleListExpanded}
              onEdit={handleEditProduct}
              onDelete={handleDeleteProduct}
            />
          </div>
        ) : (
          <SavedBasalView
            embedded
            items={basalDoses}
            loading={loading}
            loadError={loadError}
            searchQuery={basalSearch}
            onSearchChange={setBasalSearch}
            sortBy={basalSort}
            onSortChange={setBasalSort}
            isExpanded={isListExpanded}
            onToggleExpanded={handleToggleListExpanded}
            onEdit={handleEditBasal}
            onDelete={handleDeleteBasal}
          />
        )}
      </section>

      {/* Edit Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-catalog-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 modal-safe"
        >
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E8D5A3] bg-[#5C0A1E] px-5 py-4 text-[#FFF8EC]">
              <h3 id="edit-catalog-dialog-title" className="font-display text-lg font-bold">
                {editing.kind === 'products' ? 'Edit Product' : 'Edit Basal Dose'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close edit dialog"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#E8D5A3] hover:bg-[#FFFFFF]/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-5" noValidate>
              {editError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#5C0A1E]/30 bg-[#5C0A1E]/10 px-3.5 py-2.5 text-sm font-medium text-[#5C0A1E]"
                >
                  {editError}
                </div>
              )}

              <CatalogFormFields
                idPrefix={editing.kind === 'products' ? 'edit-product' : 'edit-basal'}
                showCategory={editing.kind === 'products'}
                category={editCategory}
                basisCategory={editing.kind === 'basal' ? 'basal' : null}
                onCategoryChange={(cat) => {
                  setEditCategory(cat);
                  if (editError === CATEGORY_REQUIRED_ERROR_MESSAGE) {
                    setEditError(null);
                  }
                }}
                nameLabel={editing.kind === 'products' ? 'Product Name' : 'Basal Dose Name'}
                namePlaceholder={
                  editing.kind === 'products'
                    ? 'e.g. Copper Oxychloride 50% WP'
                    : 'e.g. Neem Cake / Single Super Phosphate'
                }
                infoPlaceholder={
                  editing.kind === 'products'
                    ? 'Optional usage notes or crop stage guidance'
                    : 'Optional basal application notes'
                }
                name={editName}
                doseRaw={editDoseRaw}
                doseError={editDoseError}
                formulation={editFormulation}
                information={editInfo}
                onNameChange={setEditName}
                onDoseChange={(val) => {
                  setEditDoseRaw(val);
                  if (editDoseError && isValidPositiveDoseRaw(val)) {
                    setEditDoseError(null);
                  }
                }}
                onFormulationChange={setEditFormulation}
                onInfoChange={setEditInfo}
                accentRingClass={
                  editing.kind === 'products' ? 'focus:border-[#5C0A1E]' : 'focus:border-[#0B3D2E]'
                }
              />

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[46px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2.5 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className={`min-h-[46px] flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#FFF8EC] transition-colors disabled:opacity-60 ${
                    editing.kind === 'products'
                      ? 'bg-[#5C0A1E] hover:bg-[#5C0A1E]/90'
                      : 'bg-[#0B3D2E] hover:bg-[#0B3D2E]/90'
                  }`}
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-catalog-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-6 shadow-xl">
            <h3
              id="delete-catalog-dialog-title"
              className="font-display text-lg font-bold text-[#5C0A1E]"
            >
              Confirm Delete
            </h3>
            <p className="mt-2 text-sm text-[#2B2118]/85">
              Remove <span className="font-semibold text-[#2B2118]">{deleting.item.name}</span>
              {formatSmartDose(deleting.item.doseValue, deleting.item.formulation)
                ? ` (${formatSmartDose(deleting.item.doseValue, deleting.item.formulation)})`
                : ''}{' '}
              from saved {deleting.kind === 'products' ? 'products' : 'basal doses'}?
            </p>
            {deleteError && (
              <p role="alert" className="mt-3 text-sm font-medium text-[#5C0A1E]">
                {deleteError}
              </p>
            )}
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#E8D5A3] bg-[#FFF8EC] px-4 py-2 text-sm font-semibold text-[#2B2118] hover:bg-[#E8D5A3]/40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletePending}
                onClick={handleConfirmDelete}
                className="min-h-[44px] flex-1 rounded-xl bg-[#5C0A1E] px-4 py-2 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90 disabled:opacity-60"
              >
                {deletePending ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Product Name Warning Modal */}
      {duplicateWarning && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="duplicate-catalog-product-title"
          data-testid="duplicate-catalog-product-dialog"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#2B2118]/55 modal-safe"
        >
          <div className="w-full max-w-sm rounded-2xl border-2 border-[#5C0A1E] bg-[#FFF8EC] p-6 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#5C0A1E]" />
              <div className="min-w-0">
                <h3
                  id="duplicate-catalog-product-title"
                  className="font-display text-lg font-bold text-[#5C0A1E]"
                >
                  Duplicate Product Warning
                </h3>
                <p
                  data-testid="duplicate-catalog-product-message"
                  className="mt-2 text-sm font-semibold text-[#5C0A1E]"
                >
                  {duplicateWarning}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                data-testid="duplicate-catalog-product-ok"
                onClick={() => setDuplicateWarning(null)}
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
