import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Package, Plus, Sprout, X} from 'lucide-react';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  DATA_UPDATED_EVENT,
  addBasalDose,
  addProduct,
  deleteBasalDose,
  deleteProduct,
  getAllBasalDoses,
  getAllProducts,
  updateBasalDose,
  updateProduct,
} from '../../db/storage';
import type {ProductImportCategory} from '../../utils/productImportLogic';
import {
  DOSE_VALUE_ERROR_MESSAGE,
  applyRecordUpdate,
  buildDuplicateProductNameMessage,
  findDuplicateCatalogItemByName,
  formatSmartDose,
  isValidPositiveDoseRaw,
  removeRecordById,
  validateProductInput,
  type FormulationType,
  type ProductCategory,
  type ProductRecord,
  type ProductSortFilter,
} from '../../utils/productLogic';
import {
  formatProductAddToast,
  formatProductDeleteToast,
  formatProductUpdateToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';
import {CatalogFormFields} from '../products/CatalogFormFields';
import {SavedBasalView, SavedProductsView} from '../products/SavedCatalogViews';

type FormSection = 'products' | 'basal';
type SavedListSubTab = 'products' | 'basal';

export interface ProductsImportLandingState {
  category: ProductImportCategory;
  message: string;
  token: number;
}

interface ProductsTabProps {
  importLanding?: ProductsImportLandingState | null;
  onDismissImportLanding?: () => void;
}

interface EditingState {
  kind: FormSection;
  item: ProductRecord;
}

interface DeletingState {
  kind: FormSection;
  item: ProductRecord;
}

export const ProductsTab: React.FC<ProductsTabProps> = ({
  importLanding = null,
  onDismissImportLanding,
}) => {
  const savedCatalogContainerRef = useRef<HTMLDivElement | null>(null);
  const [formSection, setFormSection] = useState<FormSection>(
    importLanding?.category === 'basal' ? 'basal' : 'products'
  );
  const [savedSubTab, setSavedSubTab] = useState<SavedListSubTab>(
    importLanding?.category === 'basal' ? 'basal' : 'products'
  );

  // Shared catalogs
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basalDoses, setBasalDoses] = useState<ProductRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Add Product form state
  const [productCategory, setProductCategory] = useState<ProductCategory | null>(null);
  const [productName, setProductName] = useState('');
  const [productDoseRaw, setProductDoseRaw] = useState('');
  const [productFormulation, setProductFormulation] = useState<FormulationType>('Powder');
  const [productInfo, setProductInfo] = useState('');
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [productDoseError, setProductDoseError] = useState<string | null>(null);
  const [productSaving, setProductSaving] = useState(false);

  // Add Basal Dose form state (completely separate, no Spray/Drip category)
  const [basalName, setBasalName] = useState('');
  const [basalDoseRaw, setBasalDoseRaw] = useState('');
  const [basalFormulation, setBasalFormulation] = useState<FormulationType>('Powder');
  const [basalInfo, setBasalInfo] = useState('');
  const [basalFormError, setBasalFormError] = useState<string | null>(null);
  const [basalDoseError, setBasalDoseError] = useState<string | null>(null);
  const [basalSaving, setBasalSaving] = useState(false);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);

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

  useEffect(() => {
    let active = true;
    const loadCatalogs = () => {
      Promise.all([getAllProducts(), getAllBasalDoses()])
        .then(([loadedProducts, loadedBasal]) => {
          if (active) {
            setProducts(loadedProducts);
            setBasalDoses(loadedBasal);
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) {
            setLoadError('Unable to load saved items from device storage.');
            setLoading(false);
          }
        });
    };

    loadCatalogs();
    window.addEventListener(DATA_UPDATED_EVENT, loadCatalogs);
    return () => {
      active = false;
      window.removeEventListener(DATA_UPDATED_EVENT, loadCatalogs);
    };
  }, []);

  useLayoutEffect(() => {
    if (!importLanding) return;
    const targetSubTab: SavedListSubTab = importLanding.category === 'basal' ? 'basal' : 'products';
    setSavedSubTab(targetSubTab);
    setFormSection(targetSubTab);

    if (loading) return;
    const container = savedCatalogContainerRef.current;
    if (!container) return;
    const selector =
      importLanding.category === 'drip'
        ? '[data-testid="drip-products-section"]'
        : '[data-testid="products-import-result-banner"]';
    const targetEl = container.querySelector<HTMLElement>(selector) ?? container;
    const headerEl = document.querySelector<HTMLElement>('[data-testid="app-header"]');
    const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : 56;
    const targetTop = targetEl.getBoundingClientRect().top + window.scrollY - headerHeight - 12;
    window.scrollTo({top: Math.max(0, targetTop), behavior: 'auto'});
  }, [importLanding, loading]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormError(null);
    setProductDoseError(null);
    setStatusNotice(null);

    const validated = validateProductInput(
      {
        name: productName,
        doseRaw: productDoseRaw,
        formulation: productFormulation,
        information: productInfo,
        category: productCategory,
      },
      {requireCategory: true}
    );

    if (!validated.ok) {
      if (validated.field === 'dose') {
        setProductDoseError(validated.error);
      } else {
        setProductFormError(validated.error);
        if (!isValidPositiveDoseRaw(productDoseRaw)) {
          setProductDoseError(DOSE_VALUE_ERROR_MESSAGE);
        }
      }
      return;
    }

    if (
      validated.category &&
      findDuplicateCatalogItemByName(products, validated.name, {category: validated.category})
    ) {
      setDuplicateWarning(buildDuplicateProductNameMessage(validated.category));
      return;
    }

    setProductSaving(true);
    try {
      const created = await addProduct({
        name: validated.name,
        doseValue: validated.doseValue,
        formulation: validated.formulation,
        information: validated.information,
        category: validated.category,
      });
      setProducts((prev) => [created, ...prev]);
      setProductCategory(null);
      setProductName('');
      setProductDoseRaw('');
      setProductDoseError(null);
      setProductInfo('');
      setSavedSubTab('products');
      setStatusNotice(
        `Added ${created.name} (${formatSmartDose(created.doseValue, created.formulation)}) under ${created.category}`
      );
      showSuccessToast(formatProductAddToast(created.name));
    } catch {
      const errMsg = 'Failed to save product to IndexedDB.';
      setProductFormError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setProductSaving(false);
    }
  };

  const handleAddBasal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBasalFormError(null);
    setBasalDoseError(null);
    setStatusNotice(null);

    const validated = validateProductInput({
      name: basalName,
      doseRaw: basalDoseRaw,
      formulation: basalFormulation,
      information: basalInfo,
    });

    if (!validated.ok) {
      if (validated.field === 'dose') {
        setBasalDoseError(validated.error);
      } else {
        setBasalFormError(validated.error);
        if (!isValidPositiveDoseRaw(basalDoseRaw)) {
          setBasalDoseError(DOSE_VALUE_ERROR_MESSAGE);
        }
      }
      return;
    }

    if (findDuplicateCatalogItemByName(basalDoses, validated.name)) {
      setDuplicateWarning(buildDuplicateProductNameMessage('Basal Dose'));
      return;
    }

    setBasalSaving(true);
    try {
      const created = await addBasalDose({
        name: validated.name,
        doseValue: validated.doseValue,
        formulation: validated.formulation,
        information: validated.information,
      });
      setBasalDoses((prev) => [created, ...prev]);
      setBasalName('');
      setBasalDoseRaw('');
      setBasalDoseError(null);
      setBasalInfo('');
      setSavedSubTab('basal');
      setStatusNotice(
        `Added ${created.name} (${formatSmartDose(created.doseValue, created.formulation)})`
      );
      showSuccessToast(formatProductAddToast(created.name));
    } catch {
      const errMsg = 'Failed to save basal dose to IndexedDB.';
      setBasalFormError(errMsg);
      showErrorToast(errMsg);
    } finally {
      setBasalSaving(false);
    }
  };

  const openEditModal = (kind: FormSection, item: ProductRecord) => {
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
  };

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
        setProducts((prev) => applyRecordUpdate(prev, updated));
        setStatusNotice(
          `Updated ${updated.name} (${formatSmartDose(updated.doseValue, updated.formulation)})`
        );
        showSuccessToast(formatProductUpdateToast(updated.name));
      } else {
        const updated = await updateBasalDose(editing.item, {
          name: validated.name,
          doseValue: validated.doseValue,
          formulation: validated.formulation,
          information: validated.information,
        });
        setBasalDoses((prev) => applyRecordUpdate(prev, updated));
        setStatusNotice(
          `Updated ${updated.name} (${formatSmartDose(updated.doseValue, updated.formulation)})`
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
        setProducts((prev) => removeRecordById(prev, deleting.item.id));
      } else {
        await deleteBasalDose(deleting.item.id);
        setBasalDoses((prev) => removeRecordById(prev, deleting.item.id));
      }
      setStatusNotice(`Deleted ${deleting.item.name}`);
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
      <div className="px-4 space-y-3">
        {/* Form Switcher: Products vs Basal Dose */}
        <div className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-2 shadow-sm">
          <div role="tablist" aria-label="Product sections" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={formSection === 'products'}
              onClick={() => {
                setFormSection('products');
                setStatusNotice(null);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                formSection === 'products'
                  ? 'bg-[#5C0A1E] text-[#FFF8EC]'
                  : 'bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
              }`}
            >
              <Package className="h-4 w-4 shrink-0" />
              <span>Products</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={formSection === 'basal'}
              onClick={() => {
                setFormSection('basal');
                setStatusNotice(null);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                formSection === 'basal'
                  ? 'bg-[#0B3D2E] text-[#FFF8EC]'
                  : 'bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
              }`}
            >
              <Sprout className="h-4 w-4 shrink-0" />
              <span>Basal Dose</span>
            </button>
          </div>
        </div>

        {/* Active Add Form */}
        {formSection === 'products' ? (
          <section
            aria-labelledby="add-product-heading"
            className="min-w-0 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
          >
            <div className="flex items-center gap-3 border-b border-[#E8D5A3]/70 pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="add-product-heading"
                  className="font-display text-lg font-bold text-[#5C0A1E]"
                >
                  Add Product
                </h2>
                <p className="text-xs text-[#2B2118]/70">
                  Smart unit converts automatically (GM/KG or ML/LTR)
                </p>
              </div>
            </div>

            <form onSubmit={handleAddProduct} className="mt-4 space-y-4" noValidate>
              {productFormError && (
                <div
                  role="alert"
                  data-testid="product-form-error"
                  className="rounded-xl border border-[#5C0A1E]/30 bg-[#5C0A1E]/10 px-3.5 py-2.5 text-sm font-medium text-[#5C0A1E]"
                >
                  {productFormError}
                </div>
              )}

              {statusNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-3.5 py-2.5 text-sm font-medium text-[#0B3D2E]"
                >
                  {statusNotice}
                </div>
              )}

              <CatalogFormFields
                idPrefix="product"
                showCategory
                category={productCategory}
                onCategoryChange={(cat) => {
                  setProductCategory(cat);
                  if (productFormError === 'Pehle Spray ya Drip select karo') {
                    setProductFormError(null);
                  }
                }}
                nameLabel="Product Name"
                namePlaceholder="e.g. Copper Oxychloride 50% WP"
                infoPlaceholder="Optional usage notes or crop stage guidance"
                name={productName}
                doseRaw={productDoseRaw}
                doseError={productDoseError}
                formulation={productFormulation}
                information={productInfo}
                onNameChange={setProductName}
                onDoseChange={(val) => {
                  setProductDoseRaw(val);
                  if (productDoseError && isValidPositiveDoseRaw(val)) {
                    setProductDoseError(null);
                  }
                }}
                onFormulationChange={setProductFormulation}
                onInfoChange={setProductInfo}
                accentRingClass="focus:border-[#5C0A1E]"
              />

              <button
                type="submit"
                disabled={productSaving}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-5 py-3 text-base font-semibold text-[#FFF8EC] transition-colors hover:bg-[#5C0A1E]/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{productSaving ? 'Saving...' : 'Add Product'}</span>
              </button>
            </form>
          </section>
        ) : (
          <section
            aria-labelledby="add-basal-heading"
            className="min-w-0 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-5 sm:p-6 shadow-sm"
          >
            <div className="flex items-center gap-3 border-b border-[#E8D5A3]/70 pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
                <Plus className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="add-basal-heading"
                  className="font-display text-lg font-bold text-[#0B3D2E]"
                >
                  Add Basal Dose
                </h2>
                <p className="text-xs text-[#2B2118]/70">
                  Separate basal catalog · Smart unit (GM/KG or ML/LTR)
                </p>
              </div>
            </div>

            <form onSubmit={handleAddBasal} className="mt-4 space-y-4" noValidate>
              {basalFormError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#5C0A1E]/30 bg-[#5C0A1E]/10 px-3.5 py-2.5 text-sm font-medium text-[#5C0A1E]"
                >
                  {basalFormError}
                </div>
              )}

              {statusNotice && (
                <div
                  role="status"
                  className="rounded-xl border border-[#0B3D2E]/25 bg-[#0B3D2E]/10 px-3.5 py-2.5 text-sm font-medium text-[#0B3D2E]"
                >
                  {statusNotice}
                </div>
              )}

              <CatalogFormFields
                idPrefix="basal"
                basisCategory="basal"
                nameLabel="Basal Dose Name"
                namePlaceholder="e.g. Neem Cake / Single Super Phosphate"
                infoPlaceholder="Optional basal application notes"
                name={basalName}
                doseRaw={basalDoseRaw}
                doseError={basalDoseError}
                formulation={basalFormulation}
                information={basalInfo}
                onNameChange={setBasalName}
                onDoseChange={(val) => {
                  setBasalDoseRaw(val);
                  if (basalDoseError && isValidPositiveDoseRaw(val)) {
                    setBasalDoseError(null);
                  }
                }}
                onFormulationChange={setBasalFormulation}
                onInfoChange={setBasalInfo}
                accentRingClass="focus:border-[#0B3D2E]"
              />

              <button
                type="submit"
                disabled={basalSaving}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-3 text-base font-semibold text-[#FFF8EC] transition-colors hover:bg-[#0B3D2E]/90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{basalSaving ? 'Saving...' : 'Add Basal Dose'}</span>
              </button>
            </form>
          </section>
        )}

        {/* Post-import Result Message & Saved Catalogs */}
        <div ref={savedCatalogContainerRef} className="space-y-3">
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

          {/* Saved List Sub-Tabs Below the Form */}
          <div className="scroll-mt-20 rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-2 shadow-sm">
            <div role="tablist" aria-label="Saved catalog lists" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                role="tab"
                data-testid="saved-products-subtab"
                aria-selected={savedSubTab === 'products'}
                onClick={() => setSavedSubTab('products')}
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
                onClick={() => setSavedSubTab('basal')}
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
          </div>

          {/* Active Saved List View Only */}
          {savedSubTab === 'products' ? (
            <SavedProductsView
              items={products}
              loading={loading}
              loadError={loadError}
              searchQuery={productSearch}
              onSearchChange={setProductSearch}
              sortBy={productSort}
              onSortChange={setProductSort}
              onEdit={(item) => openEditModal('products', item)}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleting({kind: 'products', item});
              }}
            />
          ) : (
            <SavedBasalView
              items={basalDoses}
              loading={loading}
              loadError={loadError}
              searchQuery={basalSearch}
              onSearchChange={setBasalSearch}
              sortBy={basalSort}
              onSortChange={setBasalSort}
              onEdit={(item) => openEditModal('basal', item)}
              onDelete={(item) => {
                setDeleteError(null);
                setDeleting({kind: 'basal', item});
              }}
            />
          )}
        </div>
      </div>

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
                  if (editError === 'Pehle Spray ya Drip select karo') {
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
