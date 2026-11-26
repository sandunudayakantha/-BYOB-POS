import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Button } from '@/atomic/atm.button';

export interface AddMenuItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableProducts: any[];
  selectedProductId: string;
  setSelectedProductId: (id: string) => void;
  customPrice: string;
  setCustomPrice: (price: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const AddMenuItemModal: React.FC<AddMenuItemModalProps> = ({
  isOpen,
  onClose,
  availableProducts,
  selectedProductId,
  setSelectedProductId,
  customPrice,
  setCustomPrice,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Product to Menu">
      <form onSubmit={onSubmit} className="space-y-4">
        {availableProducts.length === 0 ? (
          <p className="text-sm text-slate-500">
            All available branch catalog products are already added to this menu.
          </p>
        ) : (
          <>
            <Select
              label="Select Product"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              options={availableProducts.map((p) => ({
                value: p.id || p._id,
                label: `${p.name}${p.categoryName ? ` (${p.categoryName})` : ''}`,
              }))}
              required
            />

            <Input
              label="Menu Price (LKR)"
              type="number"
              step="0.01"
              placeholder="e.g. 1450.00"
              value={customPrice}
              onChange={(e: any) => setCustomPrice(e.target.value)}
              required
            />

            <Button
              type="submit"
              variant="primary"
              rounded="full"
              disabled={isSubmitting}
              isLoading={isSubmitting}
              className="w-full py-3 font-bold text-sm shadow-none"
            >
              Add to Menu
            </Button>
          </>
        )}
      </form>
    </Modal>
  );
};
