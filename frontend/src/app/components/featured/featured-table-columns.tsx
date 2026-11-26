import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { FeaturedSectionModel } from '@/app/models/featured.model';
import { PencilIcon, TrashIcon, ShoppingBagIcon } from '@heroicons/react/24/outline';

export interface FeaturedTableColumnsProps {
  onOpenProducts: (section: FeaturedSectionModel) => void;
  onEdit: (section: FeaturedSectionModel) => void;
  onDelete: (section: FeaturedSectionModel) => void;
  onToggleStatus: (section: FeaturedSectionModel) => void;
}

export function buildFeaturedColumns({
  onOpenProducts,
  onEdit,
  onDelete,
  onToggleStatus,
}: FeaturedTableColumnsProps): Column<FeaturedSectionModel>[] {
  return [
    {
      key: 'title',
      header: 'Banner Title',
      render: (row) => (
        <div>
          <span className="font-bold text-slate-900 dark:text-white block">{row.title}</span>
          <span className="text-xs text-slate-400">{row.description || 'No description'}</span>
        </div>
      ),
    },
    {
      key: 'products',
      header: 'Featured Products',
      render: (row) => {
        const count = row.products?.length || 0;
        return (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            rounded="full"
            onClick={() => onOpenProducts(row)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-surface-muted text-ink-secondary hover:bg-primary-light hover:text-primary font-bold text-xs border border-theme"
          >
            <ShoppingBagIcon className="w-3.5 h-3.5 text-primary" />
            <span>{count} Items Assigned</span>
          </Button>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onToggleStatus(row)}
          className="p-0 hover:bg-transparent hover:opacity-80"
          title="Click to toggle status"
        >
          <Badge variant={row.isActive ? 'success' : 'danger'}>
            {row.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </Button>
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
            onClick={() => onEdit(row)}
            className="p-1.5 rounded-lg border border-theme text-ink-secondary hover:bg-surface-muted"
            title="Edit Section"
          >
            <PencilIcon className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(row)}
            className="p-1.5 rounded-lg border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete Section"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];
}
