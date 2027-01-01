import React from 'react';
import type {
  InventoryItemModel,
  KitchenPrepDefinitionModel,
  RawInventoryBatchModel,
  KitchenPrepBatchModel,
} from '@/app/models/inventory.model';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { Card } from '@/atomic/atm.card';
import { Alert } from '@/atomic/atm.alert';
import { WastageLogSection } from './wastage-log-section.component';
import {
  ArrowLeftIcon,
  PencilSquareIcon,
  PlusIcon,
  CalendarDaysIcon,
  BeakerIcon,
  ClockIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  TrashIcon,
  BuildingStorefrontIcon,
  CakeIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline';

export interface RawItemDetailProps {
  branchId: number;
  item: InventoryItemModel;
  preps: KitchenPrepDefinitionModel[];
  batches: RawInventoryBatchModel[];
  prepBatches: KitchenPrepBatchModel[];
  batchesLoading: boolean;
  onBack: () => void;
  onEditItem: () => void;
  onInwardStock: () => void;
  onDefinePrep: () => void;
  onEditPrep: (prep: KitchenPrepDefinitionModel) => void;
  onLogPrepBatch: (prep: KitchenPrepDefinitionModel) => void;
  onDeleteItem?: (item: InventoryItemModel) => void;
}

export const RawItemDetail: React.FC<RawItemDetailProps> = ({
  branchId,
  item,
  preps,
  batches,
  prepBatches,
  batchesLoading,
  onBack,
  onEditItem,
  onInwardStock,
  onDefinePrep,
  onEditPrep,
  onLogPrepBatch,
  onDeleteItem,
}) => {
  const [prepsPage, setPrepsPage] = React.useState(1);
  const [batchesPage, setBatchesPage] = React.useState(1);
  const [batchStatusFilter, setBatchStatusFilter] = React.useState<'ALL' | 'ACTIVE'>('ALL');

  const PREPS_PAGE_SIZE = 4;
  const BATCHES_PAGE_SIZE = 4;

  const itemPreps = preps.filter((p) => p.baseRawItemId === item.id);
  const totalPrepPages = Math.ceil(itemPreps.length / PREPS_PAGE_SIZE) || 1;
  const currentPrepPage = Math.min(prepsPage, totalPrepPages);
  const paginatedPreps = itemPreps.slice(
    (currentPrepPage - 1) * PREPS_PAGE_SIZE,
    currentPrepPage * PREPS_PAGE_SIZE
  );

  const filteredBatches = React.useMemo(() => {
    if (batchStatusFilter === 'ACTIVE') {
      return batches.filter((b) => b.status === 'ACTIVE' && b.quantityRemaining > 0);
    }
    return batches;
  }, [batches, batchStatusFilter]);

  const totalBatchPages = Math.ceil(filteredBatches.length / BATCHES_PAGE_SIZE) || 1;
  const currentBatchPage = Math.min(batchesPage, totalBatchPages);
  const paginatedBatches = filteredBatches.slice(
    (currentBatchPage - 1) * BATCHES_PAGE_SIZE,
    currentBatchPage * BATCHES_PAGE_SIZE
  );

  const itemPrepBatches = prepBatches.filter((b) => {
    if (b.baseRawItemId) return b.baseRawItemId === item.id;
    const matchedPrep = preps.find((p) => p.id === b.prepDefinitionId);
    return matchedPrep && matchedPrep.baseRawItemId === item.id;
  });

  const totalRawWastage = itemPrepBatches.reduce((acc, b) => acc + (b.wastageQuantity || 0), 0);
  const totalWastageCost = totalRawWastage * (item.unitCost || 0);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onBack}
            title="Back to all raw items"
          >
            <ArrowLeftIcon className="w-4 h-4" />
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-extrabold text-ink">{item.name}</h3>
              {item.itemType === 'BAR_BEVERAGE' && (
                <Badge variant="info" size="sm" className="gap-1">
                  <BeakerIcon className="w-3.5 h-3.5" />
                  Bar Beverage
                </Badge>
              )}
              {item.itemType === 'DIRECT_RESALE' && (
                <Badge variant="primary" size="sm" className="gap-1">
                  <BuildingStorefrontIcon className="w-3.5 h-3.5" />
                  Direct Resale
                </Badge>
              )}
              {(!item.itemType || item.itemType === 'RAW_MATERIAL') && (
                <Badge variant="default" size="sm" className="gap-1">
                  <CakeIcon className="w-3.5 h-3.5" />
                  Kitchen Raw
                </Badge>
              )}
              {item.canMakePreps === false && (
                <Badge variant="secondary" size="sm">
                  No Kitchen Preps
                </Badge>
              )}
              {item.currentStock <= item.reorderThreshold && (
                <Badge variant="warning" size="sm">
                  Low Stock
                </Badge>
              )}
            </div>
            <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-3">
              {item.sku && (
                <span>
                  SKU: <strong className="text-ink-secondary">{item.sku}</strong>
                </span>
              )}
              <span>
                Supplier:{' '}
                <strong className="text-ink-secondary">{item.supplierName || 'Direct / None'}</strong>
              </span>
              <span>
                Tracking Unit:{' '}
                <strong className="text-ink-secondary">
                  {item.uomName || item.uomSymbol} ({item.uomSymbol})
                </strong>
              </span>
              {item.packSize && item.dispenseUomSymbol && (
                <span className="text-info-text font-bold">
                  • 1 {item.uomSymbol} = {item.packSize} {item.dispenseUomSymbol}
                </span>
              )}
              {item.linkedProductName && (
                <span className="text-primary font-bold">
                  • Linked POS Menu Item: {item.linkedProductName}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onDeleteItem && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onDeleteItem(item)}
              className="border-danger-border text-danger hover:bg-danger-bg/40"
              title="Delete raw material"
            >
              <TrashIcon className="w-3.5 h-3.5" />
              <span>Delete Item</span>
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onEditItem}>
            <PencilSquareIcon className="w-3.5 h-3.5 text-primary" />
            <span>Edit Item</span>
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onInwardStock}>
            <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Stock Inward</span>
          </Button>
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <span className="text-xs font-semibold text-ink-muted block uppercase tracking-wider">
            Total Current Stock
          </span>
          <span className="text-2xl font-black text-ink mt-1 block">
            {Number(item.currentStock).toFixed(2)}{' '}
            <span className="text-xs font-bold text-ink-muted">{item.uomSymbol}</span>
          </span>
          {item.bottleBreakdown ? (
            <div className="mt-2 pt-2 border-t border-theme-subtle space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-ink-secondary">
                  {item.bottleBreakdown.sealedUnits} Sealed
                </span>
                <span className="font-semibold text-info-text">
                  {item.bottleBreakdown.hasOpenUnit
                    ? `1 Open: ${item.bottleBreakdown.openUnitRemaining.toFixed(0)} ${item.dispenseUomSymbol}`
                    : 'No Open Bottle'}
                </span>
              </div>
              {item.bottleBreakdown.hasOpenUnit && (
                <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full"
                    style={{
                      width: `${Math.min(100, Math.max(0, item.bottleBreakdown.openUnitPercent))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ) : null}
        </Card>

        <Card className="p-4">
          <span className="text-xs font-semibold text-ink-muted block uppercase tracking-wider">
            Weighted Unit Cost
          </span>
          <span className="text-2xl font-black text-primary mt-1 block">
            Rs. {Number(item.unitCost).toFixed(2)}{' '}
            <span className="text-xs font-bold text-ink-muted">/ {item.uomSymbol}</span>
          </span>
          {item.packSize && item.dispenseUomSymbol && (
            <span className="text-[11px] text-ink-muted block mt-1">
              Rs. {((item.unitCost || 0) / item.packSize).toFixed(3)} per {item.dispenseUomSymbol}
            </span>
          )}
        </Card>

        <Card className="p-4">
          <span className="text-xs font-semibold text-ink-muted block uppercase tracking-wider">
            Reorder Threshold
          </span>
          <span className="text-2xl font-black text-ink mt-1 block">
            {Number(item.reorderThreshold).toFixed(2)}{' '}
            <span className="text-xs font-bold text-ink-muted">{item.uomSymbol}</span>
          </span>
        </Card>

        <Card className="p-4">
          <span className="text-xs font-semibold text-danger block uppercase tracking-wider">
            Trimmings / Wastage
          </span>
          <span className="text-2xl font-black text-danger mt-1 block">
            {totalRawWastage.toFixed(2)}{' '}
            <span className="text-xs font-bold text-danger/80">{item.uomSymbol}</span>
          </span>
          <span className="text-[11px] text-ink-muted block mt-0.5">
            Est. loss: Rs. {totalWastageCost.toFixed(2)}
          </span>
        </Card>
      </div>

      {/* Two Column Grid: Preps & Batches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Preps */}
        <Card className="p-5 space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h4 className="font-extrabold text-sm text-ink flex items-center gap-2">
                <BeakerIcon className="w-4 h-4 text-primary" />
                Kitchen Preps ({itemPreps.length})
              </h4>
              <p className="text-xs text-ink-muted">Recipes chefs prepare from this raw item</p>
            </div>
            {item.canMakePreps !== false && (
              <Button type="button" variant="primary" size="sm" onClick={onDefinePrep}>
                <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Define Prep</span>
              </Button>
            )}
          </div>

          {item.canMakePreps === false && itemPreps.length === 0 ? (
            <Alert variant="info" icon={InformationCircleIcon}>
              This item is marked as not eligible for kitchen preps. To define prep recipes, click{' '}
              <strong>Edit Item</strong> and enable <strong>Can make Kitchen Preps</strong>.
            </Alert>
          ) : itemPreps.length === 0 ? (
            <div className="p-6 text-center bg-surface-muted rounded-2xl border border-dashed border-theme text-ink-muted text-xs">
              No kitchen preps defined for {item.name} yet. Click &ldquo;Define Prep&rdquo; to create recipes.
            </div>
          ) : (
            <div className="space-y-3">
              {paginatedPreps.map((prep) => {
                const isPortion =
                  prep.uomSymbol?.toLowerCase() === 'portion' ||
                  prep.uomSymbol?.toLowerCase() === 'pcs';
                return (
                  <div
                    key={prep.id}
                    className="p-3.5 rounded-xl bg-surface-muted border border-theme flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-bold text-sm text-ink block">{prep.name}</span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-[11px] text-ink-muted">
                          Yield: <strong>{Number(prep.expectedYieldPercent).toFixed(0)}%</strong>
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          • Ready Stock:{' '}
                          <strong
                            className={Number(prep.currentStock) < 0 ? 'text-danger' : ''}
                            title={
                              Number(prep.currentStock) < 0
                                ? 'Sold more than logged preps — log missing batch or check recipe.'
                                : undefined
                            }
                          >
                            {isPortion
                              ? `${Number(prep.currentStock).toFixed(0)} portions`
                              : `${Number(prep.currentStock).toFixed(2)} ${prep.uomSymbol || ''}`}
                          </strong>
                        </span>
                        {Number(prep.currentStock) < 0 && (
                          <Badge
                            variant="danger"
                            size="sm"
                            title="Sold more than logged preps — log missing batch or check recipe."
                          >
                            Check Prep
                          </Badge>
                        )}
                        {isPortion && prep.portionSizeValue && (
                          <Badge variant="primary" size="sm">
                            ⚖️ {Number(prep.portionSizeValue)} {prep.portionSizeUomSymbol || 'g'} / portion
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onEditPrep(prep)}
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5 text-ink-muted" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => onLogPrepBatch(prep)}
                      >
                        <BeakerIcon className="w-3.5 h-3.5" />
                        <span>Log Batch</span>
                      </Button>
                    </div>
                  </div>
                );
              })}

              {totalPrepPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-theme-subtle text-xs text-ink-muted">
                  <span>
                    Showing {(currentPrepPage - 1) * PREPS_PAGE_SIZE + 1} -{' '}
                    {Math.min(currentPrepPage * PREPS_PAGE_SIZE, itemPreps.length)} of{' '}
                    {itemPreps.length} preps
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPrepsPage((p) => Math.max(1, p - 1))}
                      disabled={currentPrepPage === 1}
                      className="p-1.5"
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" />
                    </Button>
                    <span className="font-bold text-ink-secondary">
                      {currentPrepPage} / {totalPrepPages}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPrepsPage((p) => Math.min(totalPrepPages, p + 1))}
                      disabled={currentPrepPage === totalPrepPages}
                      className="p-1.5"
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        {/* Right: Batches */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h4 className="font-extrabold text-sm text-ink flex items-center gap-2">
                <CalendarDaysIcon className="w-4 h-4 text-primary" />
                Inwarded Batches & Expiry Dates
              </h4>
              <p className="text-xs text-ink-muted">Automatic FIFO / FEFO consumption order</p>
            </div>
            {batches.length > 0 && (
              <div className="flex items-center bg-surface-subtle p-0.5 rounded-lg text-[11px] font-bold gap-1">
                <Button
                  type="button"
                  variant={batchStatusFilter === 'ALL' ? 'secondary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setBatchStatusFilter('ALL');
                    setBatchesPage(1);
                  }}
                  className="px-2 py-0.5 text-[11px]"
                >
                  All ({batches.length})
                </Button>
                <Button
                  type="button"
                  variant={batchStatusFilter === 'ACTIVE' ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => {
                    setBatchStatusFilter('ACTIVE');
                    setBatchesPage(1);
                  }}
                  className="px-2 py-0.5 text-[11px]"
                >
                  Active ({batches.filter((b) => b.status === 'ACTIVE' && b.quantityRemaining > 0).length})
                </Button>
              </div>
            )}
          </div>

          {batchesLoading ? (
            <div className="p-6 text-center text-xs text-ink-muted">Loading batches...</div>
          ) : filteredBatches.length === 0 ? (
            <div className="p-6 text-center bg-surface-muted rounded-2xl border border-dashed border-theme text-ink-muted text-xs">
              No batches recorded for this item.
            </div>
          ) : (
            <div className="space-y-2.5">
              {paginatedBatches.map((b) => {
                const isDepleted = b.status === 'DEPLETED' || Number(b.quantityRemaining) <= 0;
                const isExp = b.expiryDate && new Date(b.expiryDate) < new Date();
                return (
                  <div
                    key={b.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between text-xs transition ${
                      isDepleted
                        ? 'bg-surface-muted border-theme opacity-60'
                        : isExp
                        ? 'bg-danger-bg/40 border-danger-border'
                        : 'bg-surface border-theme'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink">{b.batchNumber}</span>
                        <Badge
                          variant={isDepleted ? 'secondary' : isExp ? 'danger' : 'success'}
                          size="sm"
                        >
                          {isDepleted ? 'Depleted' : isExp ? 'Expired' : 'Active'}
                        </Badge>
                        {b.supplierName && (
                          <span className="text-[10px] text-ink-muted">via {b.supplierName}</span>
                        )}
                      </div>
                      <div className="text-[11px] text-ink-muted mt-1 flex items-center gap-3">
                        <span>Inwarded: {b.receivedDate}</span>
                        {b.expiryDate && (
                          <span
                            className={`font-semibold flex items-center gap-1 ${
                              isExp ? 'text-danger' : 'text-ink-secondary'
                            }`}
                          >
                            <ClockIcon className="w-3 h-3" />
                            Expiry: {b.expiryDate}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-ink block">
                        {Number(b.quantityRemaining).toFixed(2)} /{' '}
                        {Number(b.quantityReceived).toFixed(2)} {item.uomSymbol}
                      </span>
                      <span className="text-[11px] text-primary font-semibold block">
                        Rs. {Number(b.unitCost).toFixed(2)} / unit
                      </span>
                    </div>
                  </div>
                );
              })}

              {totalBatchPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-theme-subtle text-xs text-ink-muted">
                  <span>
                    Showing {(currentBatchPage - 1) * BATCHES_PAGE_SIZE + 1} -{' '}
                    {Math.min(currentBatchPage * BATCHES_PAGE_SIZE, filteredBatches.length)} of{' '}
                    {filteredBatches.length} batches
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setBatchesPage((p) => Math.max(1, p - 1))}
                      disabled={currentBatchPage === 1}
                      className="p-1.5"
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" />
                    </Button>
                    <span className="font-bold text-ink-secondary">
                      {currentBatchPage} / {totalBatchPages}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setBatchesPage((p) => Math.min(totalBatchPages, p + 1))}
                      disabled={currentBatchPage === totalBatchPages}
                      className="p-1.5"
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Wastage Table */}
      <WastageLogSection branchId={branchId} detailItem={item} totalWastage={totalRawWastage} />
    </div>
  );
};
