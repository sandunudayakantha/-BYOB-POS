import React, { useMemo } from 'react';
import type { KitchenPrepDefinitionModel } from '@/app/models/inventory.model';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { BeakerIcon, PencilSquareIcon, PlusIcon } from '@heroicons/react/24/outline';

export interface KitchenPrepsTabProps {
  prepDefinitions: KitchenPrepDefinitionModel[];
  isLoading: boolean;
  onEditPrep: (prep: KitchenPrepDefinitionModel) => void;
  onLogBatch: (prep: KitchenPrepDefinitionModel) => void;
  onOpenAddPrep?: () => void;
}

export const KitchenPrepsTab: React.FC<KitchenPrepsTabProps> = ({
  prepDefinitions,
  isLoading,
  onEditPrep,
  onLogBatch,
  onOpenAddPrep,
}) => {
  const [searchTerm, setSearchTerm] = React.useState('');

  const filteredPreps = React.useMemo(() => {
    if (!searchTerm.trim()) return prepDefinitions;
    const term = searchTerm.toLowerCase();
    return prepDefinitions.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        (p.baseRawItemName && p.baseRawItemName.toLowerCase().includes(term))
    );
  }, [prepDefinitions, searchTerm]);

  const columns: Column<KitchenPrepDefinitionModel>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Prep Sub-Recipe',
        render: (row) => {
          const isPortionPrep =
            row.uomSymbol?.toLowerCase() === 'portion' ||
            row.uomSymbol?.toLowerCase() === 'pcs';
          return (
            <div>
              <span className="font-bold text-ink block">{row.name}</span>
              {isPortionPrep && row.portionSizeValue && (
                <span className="text-[11px] font-bold text-primary">
                  ⚖️ {Number(row.portionSizeValue)} {row.portionSizeUomSymbol || 'g'} / portion
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'baseRawItemName',
        header: 'Base Raw Material',
        render: (row) => (
          <span className="text-ink-secondary font-medium">
            {row.baseRawItemName || 'Direct Raw Item'}
          </span>
        ),
      },
      {
        key: 'expectedYieldPercent',
        header: 'Expected Yield',
        align: 'right',
        render: (row) => (
          <span className="font-semibold text-ink-secondary">
            {Number(row.expectedYieldPercent).toFixed(0)}%
          </span>
        ),
      },
      {
        key: 'currentStock',
        header: 'Ready Stock',
        align: 'right',
        render: (row) => {
          const isPortionPrep =
            row.uomSymbol?.toLowerCase() === 'portion' ||
            row.uomSymbol?.toLowerCase() === 'pcs';
          return (
            <span className="font-extrabold text-primary">
              {isPortionPrep
                ? `${Number(row.currentStock).toFixed(0)} portions`
                : `${Number(row.currentStock).toFixed(2)} ${row.uomSymbol || ''}`}
            </span>
          );
        },
      },
      {
        key: 'governance',
        header: 'Governance Rules',
        render: (row) => (
          <div className="flex flex-wrap gap-1.5">
            {row.requiresImageEvidence && (
              <Badge variant="primary" size="sm">
                📷 Photo Proof
              </Badge>
            )}
            {row.trackWastage && (
              <Badge variant="danger" size="sm">
                🗑️ Wastage Tracked
              </Badge>
            )}
          </div>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'center',
        render: (row) => (
          <div
            className="flex items-center justify-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onEditPrep(row)}
            >
              <PencilSquareIcon className="w-3.5 h-3.5 text-ink-muted" />
              <span>Edit</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onLogBatch(row)}
            >
              <BeakerIcon className="w-3.5 h-3.5" />
              <span>Log Batch</span>
            </Button>
          </div>
        ),
      },
    ],
    [onEditPrep, onLogBatch]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h3 className="font-extrabold text-lg text-ink">Admin Prep Sub-Recipes</h3>
          <p className="text-xs text-ink-muted">
            All intermediate preps configured under raw materials, including yield percentages, photo evidence, and wastage rules.
          </p>
        </div>
        {onOpenAddPrep && (
          <Button
            type="button"
            variant="primary"
            size="md"
            rounded="lg"
            onClick={onOpenAddPrep}
          >
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Define Prep</span>
          </Button>
        )}
      </div>

      <SearchBar
        value={searchTerm}
        onChange={setSearchTerm}
        onClear={() => setSearchTerm('')}
        placeholder="Search prep sub-recipes..."
        className="max-w-sm"
      />

      <DataTable
        columns={columns}
        data={filteredPreps}
        keyExtractor={(row) => String(row.id)}
        isLoading={isLoading}
        emptyMessage="No prep sub-recipes found."
        onRowClick={onEditPrep}
      />
    </div>
  );
};
