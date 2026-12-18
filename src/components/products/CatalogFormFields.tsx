import React from 'react';
import {Droplets, Sprout} from 'lucide-react';
import {
  formatSmartDose,
  getDoseBasisMeta,
  type DoseBasisCategory,
  type FormulationType,
  type ProductCategory,
} from '../../utils/productLogic';

interface CatalogFormFieldsProps {
  idPrefix: string;
  showCategory?: boolean;
  category?: ProductCategory | null;
  basisCategory?: DoseBasisCategory | null;
  onCategoryChange?: (category: ProductCategory) => void;
  nameLabel: string;
  namePlaceholder: string;
  infoPlaceholder: string;
  name: string;
  doseRaw: string;
  doseError?: string | null;
  formulation: FormulationType;
  information: string;
  onNameChange: (val: string) => void;
  onDoseChange: (val: string) => void;
  onFormulationChange: (val: FormulationType) => void;
  onInfoChange: (val: string) => void;
  accentRingClass: string;
}

export const CatalogFormFields: React.FC<CatalogFormFieldsProps> = ({
  idPrefix,
  showCategory = false,
  category = null,
  basisCategory = null,
  onCategoryChange,
  nameLabel,
  namePlaceholder,
  infoPlaceholder,
  name,
  doseRaw,
  doseError = null,
  formulation,
  information,
  onNameChange,
  onDoseChange,
  onFormulationChange,
  onInfoChange,
  accentRingClass,
}) => {
  const activeBasis = getDoseBasisMeta(basisCategory ?? category);
  const parsedDose = Number(doseRaw);
  const livePreview =
    doseRaw.trim() !== '' && Number.isFinite(parsedDose) && parsedDose > 0
      ? formatSmartDose(parsedDose, formulation)
      : null;

  return (
    <>
      {showCategory && onCategoryChange && (
        <div>
          <span className="mb-1.5 block text-sm font-semibold text-[#2B2118]">
            Category (Required)
          </span>
          <div
            className="grid grid-cols-2 gap-2"
            role="group"
            aria-label={`${idPrefix} category`}
          >
            <button
              type="button"
              data-testid={`${idPrefix}-category-spray`}
              aria-pressed={category === 'Spray'}
              onClick={() => onCategoryChange('Spray')}
              className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                category === 'Spray'
                  ? 'border-[#5C0A1E] bg-[#5C0A1E] text-[#FFF8EC] shadow-sm'
                  : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
              }`}
            >
              <Droplets className="h-4 w-4 shrink-0" />
              <span>Spray</span>
            </button>
            <button
              type="button"
              data-testid={`${idPrefix}-category-drip`}
              aria-pressed={category === 'Drip'}
              onClick={() => onCategoryChange('Drip')}
              className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                category === 'Drip'
                  ? 'border-[#0B3D2E] bg-[#0B3D2E] text-[#FFF8EC] shadow-sm'
                  : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
              }`}
            >
              <Sprout className="h-4 w-4 shrink-0" />
              <span>Drip</span>
            </button>
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor={`${idPrefix}-name`}
          className="mb-1.5 block text-sm font-semibold text-[#2B2118]"
        >
          {nameLabel}
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={namePlaceholder}
          className={`min-h-[46px] w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/60 px-3.5 py-2.5 text-base text-[#2B2118] placeholder:text-[#2B2118]/45 focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/40 ${accentRingClass}`}
        />
      </div>

      <div>
        <span className="mb-1.5 block text-sm font-semibold text-[#2B2118]">
          Formulation Type
        </span>
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-label={`${idPrefix} formulation type`}
        >
          <button
            type="button"
            aria-pressed={formulation === 'Powder'}
            onClick={() => onFormulationChange('Powder')}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
              formulation === 'Powder'
                ? 'border-[#5C0A1E] bg-[#5C0A1E] text-[#FFF8EC]'
                : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
            }`}
          >
            Powder
          </button>
          <button
            type="button"
            aria-pressed={formulation === 'Liquid'}
            onClick={() => onFormulationChange('Liquid')}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
              formulation === 'Liquid'
                ? 'border-[#0B3D2E] bg-[#0B3D2E] text-[#FFF8EC]'
                : 'border-[#E8D5A3] bg-[#FFF8EC] text-[#2B2118] hover:bg-[#E8D5A3]/40'
            }`}
          >
            Liquid
          </button>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor={`${idPrefix}-dose`}
            data-testid={`${idPrefix}-dose-label`}
            className="text-sm font-semibold text-[#2B2118]"
          >
            {activeBasis ? activeBasis.formFieldLabel : 'Dose / Praman'}
          </label>
          {livePreview && (
            <span
              data-testid={`${idPrefix}-smart-unit-preview`}
              className="text-xs font-bold tabular-nums text-[#0B3D2E]"
            >
              Auto: {livePreview}
            </span>
          )}
        </div>
        <input
          id={`${idPrefix}-dose`}
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          value={doseRaw}
          onChange={(e) => onDoseChange(e.target.value)}
          aria-invalid={Boolean(doseError)}
          aria-describedby={doseError ? `${idPrefix}-dose-error` : undefined}
          placeholder={
            formulation === 'Powder'
              ? 'Enter in grams (e.g. 500 or 1500)'
              : 'Enter in ml (e.g. 250 or 2000)'
          }
          className={`min-h-[46px] w-full rounded-xl border ${
            doseError ? 'border-[#5C0A1E]' : 'border-[#E8D5A3]'
          } bg-[#FFF8EC]/60 px-3.5 py-2.5 text-base tabular-nums text-[#2B2118] placeholder:text-[#2B2118]/45 focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/40 ${accentRingClass}`}
        />
        {doseError && (
          <p
            id={`${idPrefix}-dose-error`}
            data-testid={`${idPrefix}-dose-error`}
            role="alert"
            className="mt-1.5 text-sm font-medium text-[#5C0A1E]"
          >
            {doseError}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-info`}
          className="mb-1.5 block text-sm font-semibold text-[#2B2118]"
        >
          Information (Optional)
        </label>
        <textarea
          id={`${idPrefix}-info`}
          rows={2}
          value={information}
          onChange={(e) => onInfoChange(e.target.value)}
          placeholder={infoPlaceholder}
          className={`w-full rounded-xl border border-[#E8D5A3] bg-[#FFF8EC]/60 px-3.5 py-2.5 text-base text-[#2B2118] placeholder:text-[#2B2118]/45 focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#C9A227]/40 ${accentRingClass}`}
        />
      </div>
    </>
  );
};
