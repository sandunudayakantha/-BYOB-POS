import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { RestaurantModel } from '@/app/models/restaurant.model';
import { KeyIcon, NoSymbolIcon, CheckIcon, TrashIcon, PencilIcon } from '@heroicons/react/24/outline';

export interface RestaurantTableColumnsProps {
  onOpenResetPass: (rest: RestaurantModel) => void;
  onOpenLimitModal: (rest: RestaurantModel) => void;
  onToggleStatus: (rest: RestaurantModel) => void;
  onDelete: (rest: RestaurantModel) => void;
}

export function buildRestaurantColumns({
  onOpenResetPass,
  onOpenLimitModal,
  onToggleStatus,
  onDelete,
}: RestaurantTableColumnsProps): Column<RestaurantModel>[] {
  return [
    {
      key: 'name',
      header: 'Restaurant',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-light border border-primary-border flex items-center justify-center font-bold text-primary">
            {row.name.charAt(0)}
          </div>
          <div>
            <div className="font-bold text-slate-900">{row.name}</div>
            <div className="text-xs text-slate-400">Created {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : 'Recently'}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner Details',
      render: (row) => (
        <div>
          <div className="font-semibold text-slate-900">{row.ownerName || '—'}</div>
          <div className="text-xs text-slate-400">{row.ownerEmail || '—'}</div>
        </div>
      ),
    },
    {
      key: 'branches',
      header: 'Branches Allocation',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800">
            {row.branchesCount ?? 0} / {row.maxBranches ?? 3}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenLimitModal(row)}
            className="p-1 rounded text-ink-muted hover:text-primary"
            title="Edit branch quota"
          >
            <PencilIcon className="w-3.5 h-3.5" />
          </Button>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : 'danger'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenResetPass(row)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            title="Reset Owner Password"
          >
            <KeyIcon className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onToggleStatus(row)}
            className={`p-1.5 rounded-lg border ${
              row.status === 'ACTIVE'
                ? 'border-warning-border text-warning-text hover:bg-warning-bg'
                : 'border-theme text-ink-secondary hover:bg-surface-muted'
            }`}
            title={row.status === 'ACTIVE' ? 'Suspend Restaurant' : 'Activate Restaurant'}
          >
            {row.status === 'ACTIVE' ? <NoSymbolIcon className="w-4 h-4" /> : <CheckIcon className="w-4 h-4 text-success" />}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(row)}
            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
            title="Delete Tenant Restaurant"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];
}
