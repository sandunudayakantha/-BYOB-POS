import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Textarea } from '@/atomic/atm.textarea';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import { PhotoIcon } from '@heroicons/react/24/outline';
import { PrintStationsPicker } from './print-stations-picker.component';

interface ProductFormModalProps {
  title?: string;
  namePlaceholder?: string;
  branchId?: string | number;
  showMixologyToggle?: boolean;
  allowAutoCategory?: boolean;
  autoCategoryLabel?: string;
  isOpen: boolean;
  onClose: () => void;
  editingProduct: any;
  formData: {
    name: string;
    categoryId: string;
    description: string;
    prepTime: string;
    image: string;
    available: boolean;
    requiresRecipe?: boolean;
    printStations?: string[];
  };
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  categories: any[];
  imageFile: File | null;
  setImageFile: (f: File | null) => void;
  imagePreview: string;
  setImagePreview: (url: string) => void;
  handleFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  errors?: Record<string, string>;
  setErrors?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  title,
  namePlaceholder,
  branchId,
  showMixologyToggle = false,
  allowAutoCategory = false,
  autoCategoryLabel = 'Auto-create "Beverages" Category',
  isOpen,
  onClose,
  editingProduct,
  formData,
  setFormData,
  categories,
  imageFile,
  setImageFile,
  imagePreview,
  setImagePreview,
  handleFileChange,
  errors = {},
  setErrors,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title || (editingProduct ? 'Edit Product' : 'Add Product to Catalog')}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Product Name"
          placeholder={namePlaceholder || 'e.g. Truffle Wagyu Burger'}
          value={formData.name}
          error={errors.name}
          onChange={(e: any) => {
            setFormData({ ...formData, name: e.target.value });
            if (setErrors && errors.name) setErrors((prev) => ({ ...prev, name: '' }));
          }}
          required
        />

        <Select
          label="Category"
          value={formData.categoryId}
          error={errors.categoryId || errors.category_id}
          onChange={(e: any) => {
            setFormData({ ...formData, categoryId: e.target.value });
            if (setErrors && (errors.categoryId || errors.category_id)) {
              setErrors((prev) => ({ ...prev, categoryId: '', category_id: '' }));
            }
          }}
          options={[
            ...(allowAutoCategory ? [{ value: '', label: autoCategoryLabel }] : []),
            ...categories.map((c) => ({ value: String(c.id || c._id), label: c.name })),
          ]}
          required={!allowAutoCategory}
        />

        <Textarea
          label="Description"
          placeholder="Detailed description of ingredients and flavors..."
          value={formData.description}
          error={errors.description}
          onChange={(e: any) => {
            setFormData({ ...formData, description: e.target.value });
            if (setErrors && errors.description) setErrors((prev) => ({ ...prev, description: '' }));
          }}
        />

        <div className="space-y-2">
          <label className="block text-xs font-bold text-ink-secondary uppercase tracking-wider">
            Product Image (Cloudinary)
          </label>

          <div className="p-4 rounded-2xl border-2 border-dashed border-theme bg-surface-muted space-y-3">
            {imagePreview ? (
              <div className="flex items-center gap-4">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-20 h-20 rounded-2xl object-cover ring-2 ring-primary/40 shadow-md flex-shrink-0"
                />
                <div className="flex-1 space-y-1 min-w-0">
                  <p className="text-xs font-bold text-ink truncate">
                    {imageFile ? imageFile.name : 'Current Image'}
                  </p>
                  <p className="text-[10px] text-ink-muted">
                    {imageFile ? `${(imageFile.size / (1024 * 1024)).toFixed(2)} MB` : 'Cloudinary Hosted Image'}
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <label className="px-3 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-primary-contrast text-[11px] font-bold cursor-pointer transition shadow-sm">
                      Change File
                      <Input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      rounded="full"
                      onClick={() => {
                        setImageFile(null);
                        setImagePreview('');
                        setFormData({ ...formData, image: '' });
                      }}
                      className="px-3 py-1.5 bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold hover:bg-rose-100"
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-3">
                <div className="w-12 h-12 rounded-2xl bg-primary-light text-primary mx-auto flex items-center justify-center mb-2 border border-primary-border">
                  <PhotoIcon className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-ink-secondary">
                  Upload image file via Cloudinary
                </p>
                <p className="text-[10px] text-ink-muted mt-0.5">PNG, JPG or WEBP (Max 5MB)</p>
                <label className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-hover text-primary-contrast text-xs font-bold cursor-pointer transition shadow-sm active:scale-95">
                  <PhotoIcon className="w-4 h-4" /> Browse Image File
                  <Input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>
            )}

            <div className="pt-2 border-t border-theme">
              <p className="text-[10px] text-ink-muted font-medium mb-1">Or paste direct image URL:</p>
              <Input
                type="text"
                placeholder="https://images.unsplash.com/..."
                value={formData.image}
                onChange={(e) => {
                  setFormData({ ...formData, image: e.target.value });
                  if (!imageFile) setImagePreview(e.target.value);
                }}
                className="px-3 py-2 text-xs rounded-xl"
              />
            </div>
          </div>
        </div>

        <Input
          label="Preparation Time"
          placeholder="e.g. 15-20 mins"
          value={formData.prepTime}
          onChange={(e: any) => setFormData({ ...formData, prepTime: e.target.value })}
        />

        {branchId ? (
          <PrintStationsPicker
            branchId={branchId}
            selectedCodes={formData.printStations || []}
            onChange={(nextCodes) => setFormData({ ...formData, printStations: nextCodes })}
          />
        ) : null}

        {showMixologyToggle && (
          <div className="p-3 rounded-xl border border-theme bg-surface-muted/60 space-y-1">
            <Checkbox
              id="requiresRecipe"
              checked={formData.requiresRecipe ?? true}
              onChange={(e) => setFormData({ ...formData, requiresRecipe: e.target.checked })}
              label="Allow Mixology Recipe (Mixed Drink / Cocktail)"
            />
            <p className="text-[11px] text-ink-muted pl-6">
              Turn off for direct-sale beverages (e.g., Gal Arrack, Coca-Cola, bottled water).
            </p>
          </div>
        )}

        <div className="pt-2">
          <Checkbox
            id="available"
            checked={formData.available}
            onChange={(e) => setFormData({ ...formData, available: e.target.checked })}
            label="Product is Available for Ordering"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          rounded="full"
          disabled={isSubmitting}
          isLoading={isSubmitting}
          className="w-full font-bold shadow-none"
        >
          {editingProduct ? 'Update Product' : 'Add to Catalog'}
        </Button>
      </form>
    </Modal>
  );
};
