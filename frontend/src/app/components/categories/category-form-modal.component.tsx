import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { ShoppingBagIcon, BeakerIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import type { CategoryModel, CategoryType } from '@/app/models/product.model';

export interface CategoryFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCategory: CategoryModel | null;
  formData: {
    name: string;
    sortOrder: number;
    categoryType: CategoryType;
  };
  setFormData: React.Dispatch<
    React.SetStateAction<{ name: string; sortOrder: number; categoryType: CategoryType }>
  >;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const CategoryFormModal: React.FC<CategoryFormModalProps> = ({
  isOpen,
  onClose,
  editingCategory,
  formData,
  setFormData,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingCategory ? 'Edit Category' : 'Create Category'}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Create Under Section
          </label>
          <div className="grid grid-cols-3 gap-2">
            <Button
              type="button"
              variant={formData.categoryType === 'FOOD' ? 'primary' : 'outline'}
              size="sm"
              rounded="lg"
              onClick={() => setFormData({ ...formData, categoryType: 'FOOD' })}
              className="justify-center"
            >
              <ShoppingBagIcon className="w-4 h-4" />
              <span>Food</span>
            </Button>
            <Button
              type="button"
              variant={formData.categoryType === 'BEVERAGE' ? 'primary' : 'outline'}
              size="sm"
              rounded="lg"
              onClick={() => setFormData({ ...formData, categoryType: 'BEVERAGE' })}
              className="justify-center"
            >
              <BeakerIcon className="w-4 h-4" />
              <span>Beverage</span>
            </Button>
            <Button
              type="button"
              variant={formData.categoryType === 'BOTH' ? 'primary' : 'outline'}
              size="sm"
              rounded="lg"
              onClick={() => setFormData({ ...formData, categoryType: 'BOTH' })}
              className="justify-center"
            >
              <Squares2X2Icon className="w-4 h-4" />
              <span>Both</span>
            </Button>
          </div>
          <p className="text-[11px] text-ink-muted">
            {formData.categoryType === 'FOOD'
              ? 'Shown in Food Dishes & QR Menu.'
              : formData.categoryType === 'BEVERAGE'
                ? 'Shown in Bar & Beverages & QR Menu.'
                : 'Shown in both Food Dishes and Bar & Beverages.'}
          </p>
        </div>

        <Input
          label="Category Name"
          placeholder={
            formData.categoryType === 'BEVERAGE'
              ? 'e.g. Cocktails, Mocktails, Soft Drinks'
              : formData.categoryType === 'FOOD'
                ? 'e.g. Rice, Kottu, Appetizers, Burgers'
                : 'e.g. House Specials, Combos'
          }
          value={formData.name}
          onChange={(e: any) => setFormData({ ...formData, name: e.target.value })}
          required
        />
        <Input
          label="Display Priority Order"
          type="number"
          placeholder="0"
          value={formData.sortOrder}
          onChange={(e: any) => setFormData({ ...formData, sortOrder: Number(e.target.value) })}
        />
        <Button
          type="submit"
          variant="primary"
          rounded="full"
          disabled={isSubmitting}
          isLoading={isSubmitting}
          className="w-full font-bold shadow-none"
        >
          {editingCategory ? 'Save Changes' : 'Create Category'}
        </Button>
      </form>
    </Modal>
  );
};
