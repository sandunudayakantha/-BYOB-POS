import React, { useState } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import {
  MagnifyingGlassIcon,
  CheckIcon,
  PlusIcon,
  PhotoIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline';
import type { FeaturedSectionModel } from '@/app/models/featured.model';
import type { ProductModel } from '@/app/models/product.model';

export interface FeaturedProductsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  section: FeaturedSectionModel | null;
  allProducts: ProductModel[];
  onToggleProduct: (productId: number | string, productName: string) => void;
  selectedProductIds: (number | string)[];
}

export const FeaturedProductsManagerModal: React.FC<FeaturedProductsManagerModalProps> = ({
  isOpen,
  onClose,
  section,
  allProducts,
  onToggleProduct,
  selectedProductIds,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const filteredProducts = allProducts.filter((p) =>
    !searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize);

  const normalizedSelected = new Set(selectedProductIds.map(String));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Manage Products: ${section?.title || ''}`}
    >
      <div className="space-y-4">
        <div className="relative">
          <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-3 text-slate-400 z-10" />
          <Input
            type="text"
            placeholder="Filter catalog products..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-theme bg-surface text-xs text-ink placeholder-ink-muted focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {paginatedProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted bg-surface-muted rounded-2xl">
              No products found matching "{searchTerm}".
            </div>
          ) : (
            paginatedProducts.map((prod) => {
              const isIncluded = normalizedSelected.has(String(prod.id));
              return (
                <div
                  key={prod.id}
                  onClick={() => onToggleProduct(prod.id, prod.name)}
                  className={`p-3 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                    isIncluded
                      ? 'bg-primary-light/60 border-primary-border'
                      : 'bg-surface border-theme hover:border-primary-border'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-surface-muted overflow-hidden flex-shrink-0 flex items-center justify-center border border-theme">
                      {prod.imageUrl || prod.image ? (
                        <img
                          src={prod.imageUrl || prod.image}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <PhotoIcon className="w-5 h-5 text-ink-muted" />
                      )}
                    </div>
                    <div>
                      <span className="font-bold text-xs text-ink block">
                        {prod.name}
                      </span>
                      <span className="text-[10px] text-ink-muted">
                        {prod.categoryName || 'General Category'}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                      isIncluded
                        ? 'bg-primary text-primary-contrast font-extrabold shadow-sm'
                        : 'bg-surface-subtle text-ink-secondary'
                    }`}
                  >
                    {isIncluded ? <CheckIcon className="w-3 h-3" /> : <PlusIcon className="w-3 h-3" />}
                    <span>{isIncluded ? 'Featured' : 'Add'}</span>
                  </span>
                </div>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronLeftIcon className="w-3.5 h-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded-lg border border-theme disabled:opacity-30 disabled:pointer-events-none"
              >
                <ChevronRightIcon className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
