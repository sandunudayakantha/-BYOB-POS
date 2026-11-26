import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Button } from '@/atomic/atm.button';
import { FireIcon, CheckIcon, PlusIcon } from '@heroicons/react/24/outline';

interface ProductFeatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any;
  featuredSections: any[];
  onToggleFeature: (sectionId: string, updatedIds: string[]) => void;
}

export const ProductFeatureModal: React.FC<ProductFeatureModalProps> = ({
  isOpen,
  onClose,
  product,
  featuredSections,
  onToggleFeature,
}) => {
  if (!product) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Feature "${product.name}" on Banners`}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          Select which promotional banners should feature <span className="font-bold text-slate-900">{product.name}</span> on the customer QR menu:
        </p>

        {featuredSections.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
            No featured banners created yet for this branch. Please create a banner first under the Featured Banners menu.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {featuredSections.map((section) => {
              const currentProductIds = Array.from(
                new Set((section.products || []).map((p: any) => Number(p?._id ?? p?.id ?? p)).filter((id: number) => !isNaN(id)))
              );
              const targetProductId = Number(product._id ?? product.id);
              const isIncluded = currentProductIds.includes(targetProductId);
              return (
                <div
                  key={section._id}
                  onClick={() => {
                    const confirmMsg = isIncluded
                      ? `Are you sure you want to remove "${product.name}" from "${section.title}"?`
                      : `Are you sure you want to add "${product.name}" to "${section.title}"?`;

                    if (!window.confirm(confirmMsg)) return;

                    const updatedIds = isIncluded
                      ? currentProductIds.filter((id: number) => id !== targetProductId)
                      : [...currentProductIds, targetProductId];

                    onToggleFeature(section._id, updatedIds.map(String));
                  }}

                  className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                    isIncluded
                      ? 'bg-primary-light/60 border-primary'
                      : 'bg-surface border-theme hover:border-primary-border'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center font-bold flex-shrink-0">
                      <FireIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">{section.title}</h4>
                      <p className="text-[10px] text-slate-400">{section.description || 'Promotional section'}</p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                      isIncluded
                        ? 'bg-primary text-primary-contrast shadow-sm hover:bg-primary-hover'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {isIncluded ? (
                      <>
                        <CheckIcon className="w-4 h-4" /> Featured
                      </>
                    ) : (
                      <>
                        <PlusIcon className="w-4 h-4" /> Add to Banner
                      </>
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <Button
            type="button"
            variant="primary"
            onClick={onClose}
            className="py-2 px-4 rounded-xl font-bold text-xs"
          >
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
};
