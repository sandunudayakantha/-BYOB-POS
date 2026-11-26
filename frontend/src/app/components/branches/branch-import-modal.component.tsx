import React from 'react';
import Modal from '@/atomic/obj.modal';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import type { BranchModel } from '@/app/models/branch.model';

export interface BranchImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  branches: BranchModel[];
  importData: {
    sourceBranchId: string;
    targetBranchId: string;
    includeCategoriesAndProducts: boolean;
    includeMenus: boolean;
    includeFeatured: boolean;
  };
  setImportData: React.Dispatch<React.SetStateAction<any>>;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const BranchImportModal: React.FC<BranchImportModalProps> = ({
  isOpen,
  onClose,
  branches,
  importData,
  setImportData,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Import / Copy Catalog Between Branches">
      <form onSubmit={onSubmit} className="space-y-4">
        <p className="text-xs text-ink-muted">
          Replicate menu categories, dishes, prices, and banners into another branch instantly.
        </p>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-ink-secondary">
            Source Branch (Copy From)
          </label>
          <Select
            value={importData.sourceBranchId}
            onChange={(e: any) => setImportData({ ...importData, sourceBranchId: e.target.value })}
            options={[
              { value: '', label: 'Select Source Branch' },
              ...branches.map((b) => ({ value: b.id, label: `${b.name} ${b.isMain ? '(Main)' : ''}` })),
            ]}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-semibold text-ink-secondary">
            Target Branch (Copy Into)
          </label>
          <Select
            value={importData.targetBranchId}
            onChange={(e: any) => setImportData({ ...importData, targetBranchId: e.target.value })}
            options={[
              { value: '', label: 'Select Target Branch' },
              ...branches
                .filter((b) => b.id !== importData.sourceBranchId)
                .map((b) => ({ value: b.id, label: b.name })),
            ]}
            required
          />
        </div>

        <div className="space-y-2.5 pt-2 border-t border-theme">
          <Checkbox
            id="import-categories-products"
            checked={importData.includeCategoriesAndProducts}
            onChange={(e) =>
              setImportData({ ...importData, includeCategoriesAndProducts: e.target.checked })
            }
            label="Include Categories & Products"
          />
          <Checkbox
            id="import-menus"
            checked={importData.includeMenus}
            onChange={(e) => setImportData({ ...importData, includeMenus: e.target.checked })}
            label="Include Menus & Pricing Configurations"
          />
          <Checkbox
            id="import-featured"
            checked={importData.includeFeatured}
            onChange={(e) => setImportData({ ...importData, includeFeatured: e.target.checked })}
            label="Include Featured Banners"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          disabled={isSubmitting || !importData.sourceBranchId || !importData.targetBranchId}
          isLoading={isSubmitting}
          className="w-full py-2.5 font-bold text-sm"
        >
          {isSubmitting ? 'Importing Catalog...' : 'Start Catalog Copy'}
        </Button>
      </form>
    </Modal>
  );
};
