import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { RestaurantModel } from '@/app/models/restaurant.model';
import { KeyIcon, NoSymbolIcon, CheckIcon, TrashIcon, PencilIcon, ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';

export interface RestaurantTableColumnsProps {
  onOpenResetPass: (rest: RestaurantModel) => void;
  onOpenLimitModal: (rest: RestaurantModel) => void;
  onOpenSmsModal?: (rest: RestaurantModel) => void;
  onToggleStatus: (rest: RestaurantModel) => void;
  onDelete: (rest: RestaurantModel) => void;
}

export function buildRestaurantColumns({
  onOpenResetPass,
  onOpenLimitModal,
  onOpenSmsModal,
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
            <div className="font-bold text-ink">{row.name}</div>
            <div className="text-xs text-ink-muted">Created {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : 'Recently'}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner Details',
      render: (row) => (
        <div>
          <div className="font-semibold text-ink">{row.ownerName || '—'}</div>
          <div className="text-xs text-ink-muted">{row.ownerEmail || '—'}</div>
        </div>
      ),
    },
    {
      key: 'branches',
      header: 'Branches Allocation',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-bold text-ink">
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
          {onOpenSmsModal && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenSmsModal(row)}
              className="px-2 py-1.5 rounded-lg border border-theme text-primary hover:bg-primary-light/50 flex items-center gap-1"
              title="Manage SMS Gateway & Quota"
            >
              <ChatBubbleLeftRightIcon className="w-4 h-4" />
              <span className="text-xs font-semibold">SMS</span>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenResetPass(row)}
            className="p-1.5 rounded-lg border border-theme text-ink-secondary hover:bg-surface-muted"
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
            rounded="lg"
            onClick={() => onDelete(row)}
            className="w-8 h-8 p-0 flex items-center justify-center border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete Tenant Restaurant"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];
}
