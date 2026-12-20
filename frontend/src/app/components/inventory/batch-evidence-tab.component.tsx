import React, { useState, useMemo } from 'react';
import type {
  InventoryItemModel,
  KitchenPrepBatchModel,
  KitchenPrepDefinitionModel,
} from '@/app/models/inventory.model';
import { usePrepBatchesUseCase } from '@/app/domain/inventory/use-prep-batches.use-case';
import { EvidenceLightboxModal } from './evidence-lightbox-modal.component';
import { Card } from '@/atomic/atm.card';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import { Select } from '@/atomic/atm.select';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import {
  CameraIcon,
  TrashIcon,
  FunnelIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ScaleIcon,
  CheckBadgeIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import { sanitizeUrl } from '@/utils/url';

export interface BatchEvidenceTabProps {
  branchId: number;
  rawItems: InventoryItemModel[];
  preps: KitchenPrepDefinitionModel[];
}

export const BatchEvidenceTab: React.FC<BatchEvidenceTabProps> = ({
  branchId,
  rawItems,
  preps,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [selectedRawItemId, setSelectedRawItemId] = useState<number | null>(null);
  const [selectedPrepId, setSelectedPrepId] = useState<number | null>(null);
  const [onlyWastage, setOnlyWastage] = useState(false);

  const [activeEvidenceModal, setActiveEvidenceModal] = useState<{
    batch: KitchenPrepBatchModel;
    type: 'wastage' | 'prep';
  } | null>(null);

  const { prepBatches, total, isLoading, isFetching, refetch } = usePrepBatchesUseCase({
    branchId,
    rawItemId: selectedRawItemId,
    prepDefinitionId: selectedPrepId,
    search: search.trim() ? search.trim() : null,
    onlyWastage,
    page,
    limit: pageSize,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const totalWastage = prepBatches.reduce((acc, b) => acc + (b.wastageQuantity || 0), 0);
  const totalInput = prepBatches.reduce((acc, b) => acc + (b.rawInputQuantity || 0), 0);
  const efficiencyRate =
    totalInput > 0
      ? (((totalInput - totalWastage) / totalInput) * 100).toFixed(1)
      : null;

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
        key: 'rawItemName',
        header: 'Raw Ingredient',
        render: (b) => (
          <span className="text-ink-secondary">{(b as any).rawItemName || '—'}</span>
        ),
      },
      {
        key: 'preparedByName',
        header: 'Chef / Staff',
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
            {Number(b.rawInputQuantity).toFixed(2)}
          </span>
        ),
      },
      {
        key: 'actualYieldQuantity',
        header: 'Actual Yield',
        align: 'right',
        render: (b) => (
          <span className="font-bold text-primary">
            {Number(b.actualYieldQuantity).toFixed(2)}{' '}
            <span className="text-[10px] font-normal text-ink-muted">
              {b.outputUomSymbol || ''}
            </span>
          </span>
        ),
      },
      {
        key: 'wastageQuantity',
        header: 'Scrap / Wastage',
        align: 'right',
        render: (b) => {
          const wastePercent =
            b.rawInputQuantity > 0
              ? ((b.wastageQuantity / b.rawInputQuantity) * 100).toFixed(1)
              : 0;
          return Number(b.wastageQuantity) > 0 ? (
            <div>
              <span className="font-bold text-danger">
                {Number(b.wastageQuantity).toFixed(2)}
              </span>
              <span className="block text-[10px] text-ink-muted font-normal">
                ({wastePercent}%)
              </span>
            </div>
          ) : (
            <span className="text-ink-muted font-normal">0.00</span>
          );
        },
      },
      {
        key: 'wastageReason',
        header: 'Reason / Remarks',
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
        header: 'Photo Evidence',
        align: 'center',
        render: (b) => (
          <div className="flex items-center justify-center gap-2">
            {b.wastageImageUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveEvidenceModal({ batch: b, type: 'wastage' })}
                title="Inspect Wastage Proof"
                className="relative w-8 h-8 p-0 rounded-lg overflow-hidden border border-danger-border group hover:ring-2 hover:ring-danger"
              >
                <img
                  src={sanitizeUrl(b.wastageImageUrl)}
                  alt="Waste Proof"
                  className="w-full h-full object-cover group-hover:scale-110 transition"
                />
              </Button>
            )}
            {b.prepImageUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setActiveEvidenceModal({ batch: b, type: 'prep' })}
                title="Inspect Preparation Proof"
                className="relative w-8 h-8 p-0 rounded-lg overflow-hidden border border-primary-border group hover:ring-2 hover:ring-primary"
              >
                <img
                  src={sanitizeUrl(b.prepImageUrl)}
                  alt="Prep Proof"
                  className="w-full h-full object-cover group-hover:scale-110 transition"
                />
              </Button>
            )}
            {!b.wastageImageUrl && !b.prepImageUrl && (
              <span className="text-ink-muted text-[11px]">—</span>
            )}
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary-light text-primary">
            <ScaleIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
              Total Batches Logged
            </p>
            <p className="text-xl font-extrabold text-ink mt-0.5">{total}</p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-danger-bg/60 text-danger">
            <TrashIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
              Recorded Wastage
            </p>
            <p className="text-xl font-extrabold text-ink mt-0.5">
              {totalWastage.toFixed(2)}
              <span className="text-xs font-normal text-ink-muted ml-1">units (page)</span>
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-success-bg/60 text-success-text">
            <CheckBadgeIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
              Avg Prep Efficiency
            </p>
            <p className="text-xl font-extrabold text-ink mt-0.5">
              {efficiencyRate ? `${efficiencyRate}%` : '—'}
            </p>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-4">
          <div className="p-3 rounded-xl bg-info-bg/60 text-info-text">
            <CameraIcon className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
              Photo Verified Batches
            </p>
            <p className="text-xl font-extrabold text-ink mt-0.5">
              {prepBatches.filter((b) => b.wastageImageUrl || b.prepImageUrl).length}
              <span className="text-xs font-normal text-ink-muted ml-1">on current page</span>
            </p>
          </div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <SearchBar
              value={search}
              onChange={(val: string) => {
                setSearch(val);
                setPage(1);
              }}
              onClear={() => {
                setSearch('');
                setPage(1);
              }}
              placeholder="Search by recipe, staff, or waste reason..."
              className="flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => refetch()}
              title="Refresh logs"
              className="px-2.5 py-2"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Select
              value={selectedRawItemId ?? ''}
              onChange={(e) => {
                setSelectedRawItemId(e.target.value ? Number(e.target.value) : null);
                setPage(1);
              }}
              className="py-2 text-xs"
              options={[
                { value: '', label: 'All Raw Materials' },
                ...rawItems.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />

            <Select
              value={selectedPrepId ?? ''}
              onChange={(e) => {
                setSelectedPrepId(e.target.value ? Number(e.target.value) : null);
                setPage(1);
              }}
              className="py-2 text-xs"
              options={[
                { value: '', label: 'All Prep Recipes' },
                ...preps.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOnlyWastage((prev) => !prev);
                setPage(1);
              }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border ${
                onlyWastage
                  ? 'bg-danger-bg/70 text-danger-text border-danger-border'
                  : 'bg-surface text-ink-secondary border-theme hover:text-ink'
              }`}
            >
              <FunnelIcon className="w-3.5 h-3.5" />
              <span>Only Wastage Recorded</span>
            </Button>
          </div>
        </div>
      </Card>

      {/* Unified Atomic DataTable */}
      <DataTable
        columns={columns}
        data={prepBatches}
        keyExtractor={(b) => String(b.id)}
        isLoading={isLoading}
        emptyMessage="No batch logs found."
      />

      {/* Server Pagination Footer */}
      {total > 0 && (
        <Card className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-3.5 text-xs text-ink-muted">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong>{(page - 1) * pageSize + 1}</strong> –{' '}
              <strong>{Math.min(page * pageSize, total)}</strong> of <strong>{total}</strong>{' '}
              records
            </span>
            <span className="text-theme">|</span>
            <div className="flex items-center gap-1.5">
              <span>Per page:</span>
              <Select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="py-1 text-xs"
                options={[
                  { value: 10, label: '10' },
                  { value: 15, label: '15' },
                  { value: 25, label: '25' },
                  { value: 50, label: '50' },
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page <= 1 || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeftIcon className="w-3.5 h-3.5" />
              <span>Previous</span>
            </Button>
            <span className="px-2 font-bold text-ink-secondary">
              Page {page} of {totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page >= totalPages || isFetching}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRightIcon className="w-3.5 h-3.5" />
            </Button>
          </div>
        </Card>
      )}

      <EvidenceLightboxModal
        isOpen={Boolean(activeEvidenceModal)}
        batch={activeEvidenceModal?.batch ?? null}
        type={activeEvidenceModal?.type ?? 'wastage'}
        onClose={() => setActiveEvidenceModal(null)}
      />
    </div>
  );
};
