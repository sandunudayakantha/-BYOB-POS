import React from 'react';
import { type Column } from '@/atomic/obj.data-table';
import { Badge } from '@/atomic/atm.badge';
import { Button } from '@/atomic/atm.button';
import type { ProductModel } from '@/app/models/product.model';
import {
  TrashIcon,
  PencilIcon,
  PhotoIcon,
  BeakerIcon,
} from '@heroicons/react/24/outline';

export interface ProductTableColumnsProps {
  featuredSections: any[];
  onView: (product: ProductModel) => void;
  onRecipe: (product: ProductModel) => void;
  onFeature: (product: ProductModel) => void;
  onEdit: (product: ProductModel) => void;
  onDelete: (product: ProductModel) => void;
}

export function buildProductColumns({
  featuredSections,
  onRecipe,
  onFeature,
  onEdit,
  onDelete,
}: ProductTableColumnsProps): Column<ProductModel>[] {
  return [
    {
      key: 'name',
      header: 'Product Details',
      render: (row) => (
        <div className="flex items-center gap-3 group">
          <div className="w-12 h-12 rounded-xl bg-surface-subtle overflow-hidden flex-shrink-0 border border-theme transition group-hover:border-primary/50">
            {row.imageUrl || row.image ? (
              <img src={row.imageUrl || row.image} alt={row.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400">
                <PhotoIcon className="w-6 h-6" />
              </div>
            )}
          </div>
          <div>
            <div className="font-bold text-ink flex items-center gap-2 group-hover:text-primary transition-colors">
              <span>{row.name}</span>
            </div>
            <div className="text-xs text-slate-400 line-clamp-1">{row.description || 'No description'}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          {row.categoryName || 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'prepTime',
      header: 'Prep Time',
      render: (row) => <span className="text-slate-500 dark:text-slate-400 font-medium">{row.prepTime || '15-20 mins'}</span>,
    },
    {
      key: 'available',
      header: 'Availability',
      render: (row) => (
        <Badge variant={row.available ? 'success' : 'danger'}>
          {row.available ? 'Available' : 'Sold Out'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const featuredInCount = featuredSections.filter((s: any) =>
          s.products?.some((p: any) => String(p._id || p.id || p) === String(row.id))
        ).length;

        return (
          <div className="flex items-center justify-end gap-2 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => onRecipe(row)}
              className="h-7 px-3 font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap bg-primary-light text-primary border border-primary-border hover:bg-primary-border/40 shrink-0"
              title="Configure Ingredients, Kitchen Preps and Food Cost"
            >
              <BeakerIcon className="w-3.5 h-3.5" />
              <span>Recipe</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => onFeature(row)}
              className={`h-7 px-3 font-bold text-xs inline-flex items-center justify-center whitespace-nowrap shrink-0 border ${
                featuredInCount > 0
                  ? 'bg-primary text-primary-contrast border-primary font-extrabold shadow-card'
                  : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover border-theme'
              }`}
              title="Add or remove product from Featured Banners"
            >
              <span>{featuredInCount > 0 ? `Featured (${featuredInCount})` : 'Feature'}</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => onEdit(row)}
              className="w-7 h-7 p-0 flex items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
              title="Edit Product"
            >
              <PencilIcon className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              rounded="full"
              onClick={() => onDelete(row)}
              className="w-7 h-7 p-0 flex items-center justify-center border border-rose-200 text-rose-600 hover:bg-rose-50 shrink-0"
              title="Delete Product"
            >
              <TrashIcon className="w-4 h-4" />
            </Button>
          </div>
        );
      },
    },
  ];
}
