import React, { useState, useMemo } from 'react';
import type { InventoryItemModel, KitchenPrepBatchModel } from '@/app/models/inventory.model';
import { usePrepBatchesUseCase } from '@/app/domain/inventory/use-prep-batches.use-case';
import { TrashIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { sanitizeUrl } from '@/utils/url';
import { EvidenceLightboxModal } from './evidence-lightbox-modal.component';
import { Card } from '@/atomic/atm.card';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';

export interface WastageLogSectionProps {
  branchId: number;
  detailItem: InventoryItemModel;
  totalWastage?: number;
}

export const WastageLogSection: React.FC<WastageLogSectionProps> = ({
  branchId,
  detailItem,
  totalWastage,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [activeEvidenceModal, setActiveEvidenceModal] = useState<{
    batch: KitchenPrepBatchModel;
    type: 'wastage' | 'prep';
  } | null>(null);
  const PAGE_SIZE = 10;

  const { prepBatches, total, isLoading, isFetching } = usePrepBatchesUseCase({
    branchId,
    rawItemId: detailItem.id,
    page,
    limit: PAGE_SIZE,
    search: searchTerm.trim() ? searchTerm.trim() : null,
  });

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageWastage = prepBatches.reduce((acc, b) => acc + (b.wastageQuantity || 0), 0);
  const pageInput = prepBatches.reduce((acc, b) => acc + (b.rawInputQuantity || 0), 0);
  const avgYieldPercent =
    pageInput > 0
      ? (((pageInput - pageWastage) / pageInput) * 100).toFixed(1)
      : null;

  const displayWastage = totalWastage !== undefined ? totalWastage : pageWastage;

  const columns: Column<KitchenPrepBatchModel>[] = useMemo(
    () => [
      {
        key: 'createdAt',
        header: 'Date & Time',
        render: (b) => (
          <span className="text-ink-muted font-mono text-[11px]">
            {b.createdAt
              ? new Date(b.createdAt).toLocaleString([], {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })
              : '—'}
          </span>
        ),
      },
      {
        key: 'prepDefinitionName',
        header: 'Prep Recipe',
        render: (b) => (
          <span className="font-bold text-ink">
            {b.prepDefinitionName || 'Kitchen Prep'}
          </span>
        ),
      },
      {
        key: 'preparedByName',
        header: 'Prepared By',
        render: (b) => (
          <span className="text-ink-secondary">{b.preparedByName || 'Staff'}</span>
        ),
      },
      {
        key: 'rawInputQuantity',
        header: 'Raw Input',
        align: 'right',
        render: (b) => (
          <span className="font-medium text-ink-secondary">
            {Number(b.rawInputQuantity).toFixed(2)} {detailItem.uomSymbol}
          </span>
        ),
      },
      {
        key: 'actualYieldQuantity',
        header: 'Actual Yield',
        align: 'right',
        render: (b) => (
          <span className="font-bold text-primary">
            {Number(b.actualYieldQuantity).toFixed(2)} {b.outputUomSymbol || detailItem.uomSymbol}
          </span>
        ),
      },
      {
        key: 'wastageQuantity',
        header: 'Trimmings / Waste',
        align: 'right',
        render: (b) => {
          const wastePercent =
            b.rawInputQuantity > 0
              ? ((b.wastageQuantity / b.rawInputQuantity) * 100).toFixed(1)
              : 0;
          return (
            <div className="font-bold text-danger">
              <span>
                {Number(b.wastageQuantity).toFixed(2)} {detailItem.uomSymbol}
              </span>
              {b.rawInputQuantity > 0 && (
                <span className="block text-[10px] text-ink-muted font-normal">
                  ({wastePercent}%)
                </span>
              )}
            </div>
          );
        },
      },
      {
        key: 'wastageReason',
        header: 'Wastage Reason',
        render: (b) =>
          b.wastageReason ? (
            <Badge variant="default" size="sm">
              {b.wastageReason}
            </Badge>
          ) : (
            <span className="text-ink-muted italic text-xs">None logged</span>
          ),
      },
      {
        key: 'evidence',
        header: 'Photo Proof',
        align: 'center',
        render: (b) => (
          <div className="flex items-center justify-center gap-1.5">
            {b.wastageImageUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveEvidenceModal({ batch: b, type: 'wastage' })}
                title="Inspect Wastage Proof"
                className="w-8 h-8 p-0 rounded-lg overflow-hidden border border-danger-border block hover:ring-2 hover:ring-danger"
              >
                <img
                  src={sanitizeUrl(b.wastageImageUrl)}
                  alt="Waste Proof"
                  className="w-full h-full object-cover"
                />
              </Button>
            ) : b.prepImageUrl ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveEvidenceModal({ batch: b, type: 'prep' })}
                title="Inspect Prep Proof"
                className="w-8 h-8 p-0 rounded-lg overflow-hidden border border-primary-border block hover:ring-2 hover:ring-primary"
              >
                <img
                  src={sanitizeUrl(b.prepImageUrl)}
                  alt="Prep Proof"
                  className="w-full h-full object-cover"
                />
              </Button>
            ) : (
              <span className="text-[10px] text-ink-muted">—</span>
            )}
          </div>
        ),
      },
    ],
    [detailItem.uomSymbol]
  );

  return (
    <Card className="p-5 space-y-4">
      {/* Header with Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h4 className="font-extrabold text-sm text-ink flex items-center gap-2">
            <TrashIcon className="w-4 h-4 text-danger" />
            <span>Preparation Wastage & Trimmings Log ({total})</span>
            {isFetching && !isLoading && (
              <ArrowPathIcon className="w-3.5 h-3.5 animate-spin text-primary" />
            )}
          </h4>
          <p className="text-xs text-ink-muted">
            Live trimmings and scraps recorded by kitchen staff during prep batch executions from {detailItem.name}
          </p>
        </div>

        {total > 0 && (
          <div className="flex items-center gap-2 self-start sm:self-auto text-xs font-semibold">
            <Badge variant="danger" size="md">
              Total Wastage: {displayWastage.toFixed(2)} {detailItem.uomSymbol}
            </Badge>
            {avgYieldPercent && (
              <Badge variant="primary" size="md">
                Page Efficiency: {avgYieldPercent}%
              </Badge>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <SearchBar
          value={searchTerm}
          onChange={(val: string) => {
            setSearchTerm(val);
            setPage(1);
          }}
          onClear={() => {
            setSearchTerm('');
            setPage(1);
          }}
          placeholder="Search wastage logs by recipe, chef, reason..."
          className="max-w-xs"
        />

        <DataTable
          columns={columns}
          data={prepBatches}
          keyExtractor={(b) => String(b.id)}
          isLoading={isLoading}
          emptyMessage={
            searchTerm.trim()
              ? `No wastage logs found matching "${searchTerm}". Try modifying your search.`
              : `No preparation batches logged for ${detailItem.name} yet.`
          }
        />

        {total > 0 && totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-ink-muted pt-1">
            <span>
              Showing <strong>{(page - 1) * PAGE_SIZE + 1}</strong> –{' '}
              <strong>{Math.min(page * PAGE_SIZE, total)}</strong> of{' '}
              <strong>{total}</strong> records
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1 || isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </Button>
              <span className="font-bold text-ink-secondary">
                {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages || isFetching}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <EvidenceLightboxModal
        isOpen={Boolean(activeEvidenceModal)}
        batch={activeEvidenceModal?.batch ?? null}
        type={activeEvidenceModal?.type ?? 'wastage'}
        onClose={() => setActiveEvidenceModal(null)}
      />
    </Card>
  );
};
