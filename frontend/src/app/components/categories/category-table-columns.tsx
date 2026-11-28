import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { CategoryModel } from '@/app/models/product.model';
import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline';

export interface CategoryTableColumnsProps {
  onEdit: (cat: CategoryModel) => void;
  onDelete: (cat: CategoryModel) => void;
}

export function buildCategoryColumns({
  onEdit,
  onDelete,
}: CategoryTableColumnsProps): Column<CategoryModel>[] {
  return [
    {
      key: 'name',
      header: 'Category Name',
      render: (row) => <span className="font-bold text-ink">{row.name}</span>,
    },
    {
      key: 'categoryType',
      header: 'Type',
      render: (row) => {
        const type = row.categoryType || 'BOTH';
        const variant = type === 'BEVERAGE' ? 'info' : type === 'FOOD' ? 'warning' : 'default';
        const label = type === 'BEVERAGE' ? 'Beverage' : type === 'FOOD' ? 'Food' : 'Both';
        return <Badge variant={variant}>{label}</Badge>;
      },
    },
    {
      key: 'displayOrder',
      header: 'Display Priority Order',
      render: (row) => <span className="font-semibold text-ink-secondary">{row.displayOrder ?? 0}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.isActive ? 'primary' : 'danger'}>
          {row.isActive ? 'Active' : 'Inactive'}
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
            rounded="lg"
            onClick={() => onEdit(row)}
            className="w-8 h-8 p-0 flex items-center justify-center border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink"
            title="Edit Category"
          >
            <PencilIcon className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            rounded="lg"
            onClick={() => onDelete(row)}
            className="w-8 h-8 p-0 flex items-center justify-center border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete Category"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];
}
