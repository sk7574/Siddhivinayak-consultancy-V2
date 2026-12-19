import React from 'react';
import {Pencil, Trash2} from 'lucide-react';
import {formatSmartDose, getDoseBasisMeta, type ProductRecord} from '../../utils/productLogic';

interface CatalogItemRowProps {
  prefix: 'product' | 'basal';
  item: ProductRecord;
  doseTextColor: string;
  onEdit: (item: ProductRecord) => void;
  onDelete: (item: ProductRecord) => void;
}

export const CatalogItemRow: React.FC<CatalogItemRowProps> = React.memo(
  ({prefix, item, doseTextColor, onEdit, onDelete}) => {
    const doseDisplay = formatSmartDose(item.doseValue, item.formulation);
    const basisMeta = getDoseBasisMeta(prefix === 'basal' ? 'basal' : item.category);

    return (
      <li
        data-testid={`${prefix}-list-item`}
        className="py-3.5 first:pt-2 last:pb-1 [content-visibility:auto] [contain-intrinsic-size:auto_112px]"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span
            data-testid={`${prefix}-item-name`}
            className="min-w-0 flex-1 break-words text-base font-semibold text-[#2B2118]"
          >
            {item.name}
          </span>
          <span
            data-testid={`${prefix}-item-dose`}
            className={`shrink-0 whitespace-nowrap text-base font-bold tabular-nums ${doseTextColor}`}
          >
            {doseDisplay || '—'}
            {doseDisplay && basisMeta && (
              <span className="ml-1 text-xs font-normal text-[#2B2118]/65">
                {basisMeta.shortSlashSuffix}
              </span>
            )}
          </span>
        </div>
        <p className="mt-1 text-xs text-[#2B2118]/70">
          {item.formulation}
          {item.information ? ` · ${item.information}` : ''}
        </p>
        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label={`Edit ${item.name}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E8D5A3] bg-[#FFF8EC] px-3 py-1.5 text-xs font-semibold text-[#5C0A1E] transition-colors hover:bg-[#E8D5A3]/50"
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(item)}
            aria-label={`Delete ${item.name}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#5C0A1E]/25 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#5C0A1E] transition-colors hover:bg-[#5C0A1E]/10"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>Delete</span>
          </button>
        </div>
      </li>
    );
  }
);

CatalogItemRow.displayName = 'CatalogItemRow';
