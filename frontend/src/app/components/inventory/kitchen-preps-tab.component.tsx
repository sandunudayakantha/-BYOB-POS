import React, { useMemo } from 'react';
import type { KitchenPrepDefinitionModel } from '@/app/models/inventory.model';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import { usePrepDefinitionsUseCase } from '@/app/domain/inventory/use-prep-definitions.use-case';
import { BeakerIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';

export interface KitchenPrepsTabProps {
  branchId?: number;
  prepDefinitions: KitchenPrepDefinitionModel[];
  isLoading: boolean;
  onEditPrep: (prep: KitchenPrepDefinitionModel) => void;
  onLogBatch: (prep: KitchenPrepDefinitionModel) => void;
  onDeletePrep?: (prep: KitchenPrepDefinitionModel) => void;
  onOpenAddPrep?: () => void;
}

export const KitchenPrepsTab: React.FC<KitchenPrepsTabProps> = ({
  branchId = 0,
  prepDefinitions,
  isLoading,
  onEditPrep,
  onLogBatch,
  onDeletePrep,
  onOpenAddPrep,
}) => {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [onlyNegative, setOnlyNegative] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const pageSize = 15;

  const serverQuery = usePrepDefinitionsUseCase({
    branchId,
    search: searchTerm.trim() || undefined,
    skip: (page - 1) * pageSize,
    limit: pageSize,
  });
  const useServerPaging = branchId > 0;

  const negativeCount = React.useMemo(
    () => prepDefinitions.filter((p) => Number(p.currentStock) < 0).length,
    [prepDefinitions]
  );

  const filteredPreps = React.useMemo(() => {
    let list = prepDefinitions;
    if (onlyNegative) {
      list = list.filter((p) => Number(p.currentStock) < 0);
    }
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        (p.baseRawItemName && p.baseRawItemName.toLowerCase().includes(term))
    );
  }, [prepDefinitions, searchTerm, onlyNegative]);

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
          const isNegative = Number(row.currentStock) < 0;
          return (
            <div
              className="flex flex-col items-end gap-0.5"
              title={
                isNegative
                  ? 'Sold more than logged preps — log missing batch or check recipe.'
                  : undefined
              }
            >
              <span className={`font-extrabold ${isNegative ? 'text-danger' : 'text-primary'}`}>
                {isPortionPrep
                  ? `${Number(row.currentStock).toFixed(0)} portions`
                  : `${Number(row.currentStock).toFixed(2)} ${row.uomSymbol || ''}`}
              </span>
              {isNegative && (
                <Badge variant="danger" size="sm">
                  Check Prep
                </Badge>
              )}
            </div>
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
            {onDeletePrep && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onDeletePrep(row)}
                className="p-1.5 border-danger-border text-danger hover:bg-danger-bg/40"
                title="Delete prep sub-recipe"
              >
                <TrashIcon className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [onEditPrep, onLogBatch, onDeletePrep]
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

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchBar
          value={searchTerm}
          onChange={(val) => {
            setSearchTerm(val);
            setPage(1);
          }}
          onClear={() => {
            setSearchTerm('');
            setPage(1);
          }}
          placeholder="Search prep sub-recipes..."
          className="max-w-sm flex-1"
        />
        {(negativeCount > 0 || onlyNegative) && (
          <Button
            type="button"
            variant={onlyNegative ? 'danger' : 'outline'}
            size="sm"
            rounded="full"
            onClick={() => {
              setOnlyNegative((prev) => !prev);
              setPage(1);
            }}
            title="Show only preps with negative stock (sold more than logged preps)"
          >
            Negative Stock ({negativeCount})
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={
          useServerPaging && !onlyNegative
            ? serverQuery.prepDefinitions
            : filteredPreps.slice((page - 1) * pageSize, page * pageSize)
        }
        keyExtractor={(row) => String(row.id)}
        isLoading={useServerPaging && !onlyNegative ? serverQuery.isLoading : isLoading}
        emptyMessage={onlyNegative ? 'No preps with negative stock.' : 'No prep sub-recipes found.'}
        onRowClick={onEditPrep}
      />
      <PaginationBar
        page={Math.min(
          page,
          Math.max(
            1,
            Math.ceil(
              (useServerPaging && !onlyNegative ? serverQuery.total : filteredPreps.length) / pageSize,
            ),
          ),
        )}
        pageSize={pageSize}
        total={useServerPaging ? serverQuery.total : filteredPreps.length}
        onPageChange={setPage}
        itemLabel="preps"
      />
    </div>
  );
};
