import React, {useEffect, useState} from 'react';
import {AlertCircle, Package, Plus, Sprout} from 'lucide-react';
import {useBackNavigationLayer} from '../../hooks/useBackNavigationLayer';
import {
  DATA_UPDATED_EVENT,
  addBasalDose,
  addProduct,
  getAllBasalDoses,
  getAllProducts,
} from '../../db/storage';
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
} from '../../utils/productLogic';
import {
  formatProductAddToast,
  showErrorToast,
  showSuccessToast,
} from '../../utils/toast';
import {CatalogFormFields} from '../products/CatalogFormFields';

type FormSection = 'products' | 'basal';

export const ProductsTab: React.FC = () => {
  const [formSection, setFormSection] = useState<FormSection>('products');

  // Shared catalogs (kept for duplicate name checks in Add forms)
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [basalDoses, setBasalDoses] = useState<ProductRecord[]>([]);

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

  // Duplicate product name warning modal state
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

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
          }
        })
        .catch(() => {
          // Keep existing in-memory snapshot if background reload fails
        });
    };

    loadCatalogs();
    window.addEventListener(DATA_UPDATED_EVENT, loadCatalogs);
    return () => {
      active = false;
      window.removeEventListener(DATA_UPDATED_EVENT, loadCatalogs);
    };
  }, []);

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
                  if (productFormError === CATEGORY_REQUIRED_ERROR_MESSAGE) {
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

      </div>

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
