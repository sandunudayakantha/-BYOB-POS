import React, { useMemo } from 'react';
import type { InventoryItemModel } from '@/app/models/inventory.model';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { SearchBar } from '@/atomic/mol.search-bar';
import { Tabs } from '@/atomic/mol.tabs';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import { useInventoryItemsUseCase } from '@/app/domain/inventory/use-inventory-items.use-case';
import {
  PlusIcon,
  ExclamationTriangleIcon,
  TrashIcon,
  BeakerIcon,
  BuildingStorefrontIcon,
  CakeIcon,
} from '@heroicons/react/24/outline';

export type InventoryTypeFilter = 'ALL' | 'RAW_MATERIAL' | 'DIRECT_RESALE' | 'BAR_BEVERAGE';

export interface RawMaterialsTabProps {
  branchId?: number;
  items: InventoryItemModel[];
  isLoading: boolean;
  typeFilter?: InventoryTypeFilter;
  onTypeFilterChange?: (filter: InventoryTypeFilter) => void;
  onSelectItem: (item: InventoryItemModel) => void;
  onOpenAddModal: () => void;
  onOpenStockModal: (item: InventoryItemModel) => void;
  onDeleteItem?: (item: InventoryItemModel) => void;
}

export const RawMaterialsTab: React.FC<RawMaterialsTabProps> = ({
  branchId = 0,
  items,
  isLoading,
  typeFilter: controlledTypeFilter,
  onTypeFilterChange,
  onSelectItem,
  onOpenAddModal,
  onOpenStockModal,
  onDeleteItem,
}) => {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [page, setPage] = React.useState(1);
  const pageSize = 15;
  const [localTypeFilter, setLocalTypeFilter] = React.useState<InventoryTypeFilter>('ALL');
  const typeFilter = controlledTypeFilter ?? localTypeFilter;
  const setTypeFilter = (next: InventoryTypeFilter) => {
    setPage(1);
    if (onTypeFilterChange) {
      onTypeFilterChange(next);
    } else {
      setLocalTypeFilter(next);
    }
  };

  const serverQuery = useInventoryItemsUseCase({
    branchId,
    excludePrepared: true,
    itemType: typeFilter === 'ALL' ? undefined : typeFilter,
    search: searchTerm.trim() || undefined,
    skip: (page - 1) * pageSize,
    limit: pageSize,
  });
  const useServerPaging = branchId > 0;

  const kitchenCount = items.filter((i) => i.itemType === 'RAW_MATERIAL' || !i.itemType).length;
  const resaleCount = items.filter((i) => i.itemType === 'DIRECT_RESALE').length;
  const barCount = items.filter((i) => i.itemType === 'BAR_BEVERAGE').length;

  const filteredItems = React.useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== 'ALL') {
        if (typeFilter === 'RAW_MATERIAL' && item.itemType && item.itemType !== 'RAW_MATERIAL') return false;
        if (typeFilter !== 'RAW_MATERIAL' && item.itemType !== typeFilter) return false;
      }
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.name.toLowerCase().includes(term) ||
        (item.sku && item.sku.toLowerCase().includes(term)) ||
        (item.supplierName && item.supplierName.toLowerCase().includes(term)) ||
        (item.linkedProductName && item.linkedProductName.toLowerCase().includes(term))
      );
    });
  }, [items, searchTerm, typeFilter]);

  const columns: Column<InventoryItemModel>[] = useMemo(
    () => [
      {
        key: 'name',
        header: 'Item & SKU',
        render: (row) => {
          const isLow = row.currentStock <= row.reorderThreshold;
          return (
            <div>
              <div className="font-bold text-ink flex items-center gap-2">
                <span>{row.name}</span>
                {isLow && (
                  <Badge variant="warning" size="sm" className="gap-1">
                    <ExclamationTriangleIcon className="w-3 h-3" />
                    Low Stock
                  </Badge>
                )}
              </div>
              <div className="text-xs text-ink-muted mt-0.5 flex flex-wrap items-center gap-2">
                {row.sku && <span>SKU: {row.sku} •</span>}
                <span>{row.supplierName ? `Supplier: ${row.supplierName}` : 'Direct Stock'}</span>
                {row.linkedProductName && (
                  <span className="text-primary font-medium">
                    • POS Menu: {row.linkedProductName}
                  </span>
                )}
              </div>
            </div>
          );
        },
      },
      {
        key: 'itemType',
        header: 'Classification',
        render: (row) => {
          if (row.itemType === 'BAR_BEVERAGE') {
            return (
              <div className="inline-flex flex-col">
                <Badge variant="info" size="sm" className="gap-1 self-start">
                  <BeakerIcon className="w-3 h-3" />
                  Bar Beverage
                </Badge>
                {row.packSize && row.dispenseUomSymbol && (
                  <span className="text-[11px] text-ink-muted mt-0.5 pl-1">
                    1 {row.uomSymbol} = {row.packSize} {row.dispenseUomSymbol}
                  </span>
                )}
              </div>
            );
          }
          if (row.itemType === 'DIRECT_RESALE') {
            return (
              <Badge variant="primary" size="sm" className="gap-1">
                <BuildingStorefrontIcon className="w-3 h-3" />
                Direct Resale
              </Badge>
            );
          }
          return (
            <Badge variant="default" size="sm" className="gap-1">
              <CakeIcon className="w-3 h-3" />
              Kitchen Raw
            </Badge>
          );
        },
      },
      {
        key: 'currentStock',
        header: 'Current Stock',
        align: 'right',
        render: (row) => {
          const isBar = row.itemType === 'BAR_BEVERAGE';
          if ((isBar || row.packSize) && row.bottleBreakdown) {
            return (
              <div className="flex flex-col items-end">
                <div className="font-extrabold text-ink flex items-center gap-1.5">
                  <span>{row.bottleBreakdown.sealedUnits} Sealed</span>
                  {row.bottleBreakdown.hasOpenUnit && (
                    <span className="text-info">+ 1 Open</span>
                  )}
                  <span className="text-ink-muted font-normal text-xs">
                    ({Number(row.currentStock).toFixed(2)} {row.uomSymbol})
                  </span>
                </div>
                {row.bottleBreakdown.hasOpenUnit && (
                  <div className="flex items-center gap-2 mt-1 w-36">
                    <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, row.bottleBreakdown.openUnitPercent))}%`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-info whitespace-nowrap">
                      {row.bottleBreakdown.openUnitRemaining.toFixed(0)} {row.dispenseUomSymbol}
                    </span>
                  </div>
                )}
              </div>
            );
          }
          return (
            <span className="font-extrabold text-ink">
              {Number(row.currentStock).toFixed(2)} {row.uomSymbol || ''}
            </span>
          );
        },
      },
      {
        key: 'unitCost',
        header: 'Unit Cost',
        align: 'right',
        render: (row) => (
          <span className="font-semibold text-ink">
            Rs. {Number(row.unitCost).toFixed(2)} / {row.uomSymbol || 'unit'}
          </span>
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
              variant="primary"
              size="sm"
              onClick={() => onOpenStockModal(row)}
              title="Add stock inward"
            >
              <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Stock</span>
            </Button>
            {onDeleteItem && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onDeleteItem(row)}
                className="p-1.5 border-danger-border text-danger hover:bg-danger-bg/40"
                title="Delete raw material"
              >
                <TrashIcon className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        ),
      },
    ],
    [onOpenStockModal, onDeleteItem]
  );

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h3 className="font-extrabold text-lg text-ink">Inventory Items</h3>
          <p className="text-xs text-ink-muted">
            Kitchen ingredients, direct resale products, and bar beverages with dual-unit bottle & liquid tracking.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          rounded="lg"
          onClick={onOpenAddModal}
        >
          <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          <span>Add Item</span>
        </Button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <Tabs
          activeKey={typeFilter}
          onChange={(k) => setTypeFilter(k as typeof typeFilter)}
          items={[
            { key: 'ALL', label: 'All Items', count: items.length },
            { key: 'RAW_MATERIAL', label: 'Kitchen', count: kitchenCount, icon: CakeIcon },
            { key: 'DIRECT_RESALE', label: 'Retail Goods', count: resaleCount, icon: BuildingStorefrontIcon },
            { key: 'BAR_BEVERAGE', label: 'Bar Liquids', count: barCount, icon: BeakerIcon },
          ]}
        />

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
          placeholder="Search items, SKU, suppliers..."
          className="max-w-xs w-full"
        />
      </div>

      {/* Unified Atomic DataTable */}
      <DataTable
        columns={columns}
        data={
          useServerPaging
            ? serverQuery.items
            : filteredItems.slice((page - 1) * pageSize, page * pageSize)
        }
        keyExtractor={(row) => String(row.id)}
        isLoading={useServerPaging ? serverQuery.isLoading : isLoading}
        emptyMessage="No inventory items found matching your criteria."
        onRowClick={onSelectItem}
      />
      <PaginationBar
        page={Math.min(
          page,
          Math.max(
            1,
            Math.ceil((useServerPaging ? serverQuery.total : filteredItems.length) / pageSize),
          ),
        )}
        pageSize={pageSize}
        total={useServerPaging ? serverQuery.total : filteredItems.length}
        onPageChange={setPage}
        itemLabel="items"
      />
    </div>
  );
};
