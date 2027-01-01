import React, { useEffect, useState } from 'react';
import {
  listModifierGroups,
  getProductModifierGroups,
  assignProductModifierGroups,
  type ModifierGroupModel,
} from '@/app/data/http/modifiers/modifiers.api';
import { Modal } from '@/atomic/obj.modal';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import type { ProductModel } from '@/app/models/product.model';
import toast from 'react-hot-toast';

export interface ProductModifiersModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProductModel | null;
  branchId: string;
}

export const ProductModifiersModal: React.FC<ProductModifiersModalProps> = ({
  isOpen,
  onClose,
  product,
  branchId,
}) => {
  const [allGroups, setAllGroups] = useState<ModifierGroupModel[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !product || !branchId) return;
    let active = true;
    setIsLoading(true);
    Promise.all([
      listModifierGroups(Number(branchId)),
      getProductModifierGroups(Number(product.id)),
    ])
      .then(([groups, linked]) => {
        if (!active) return;
        setAllGroups(groups);
        setSelectedIds(linked.map((g) => g.id));
      })
      .catch(() => {
        if (active) toast.error('Failed to load add-on groups');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, product, branchId]);

  const toggleGroup = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    if (!product) return;
    setIsSaving(true);
    try {
      await assignProductModifierGroups(Number(product.id), selectedIds);
      toast.success('Product add-ons updated');
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update product add-ons');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Add-ons for ${product?.name || 'Product'}`}
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          Choose which add-on groups cashiers can pick from when ordering this item.
        </p>

        {isLoading ? (
          <div className="text-sm text-ink-muted py-6 text-center">Loading groups...</div>
        ) : allGroups.length === 0 ? (
          <div className="text-sm text-ink-muted py-6 text-center border border-theme rounded-xl bg-surface-subtle">
            No add-on groups exist yet. Create one in the &ldquo;Add-ons&rdquo; tab first.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {allGroups.map((grp) => {
              const checked = selectedIds.includes(grp.id);
              return (
                <Button
                  key={grp.id}
                  type="button"
                  variant="ghost"
                  onClick={() => toggleGroup(grp.id)}
                  className={`w-full text-left flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                    checked
                      ? 'border-primary bg-primary/5'
                      : 'border-theme bg-surface-subtle hover:border-primary/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center text-xs shrink-0 ${
                      checked
                        ? 'bg-primary border-primary text-primary-contrast'
                        : 'border-theme bg-surface'
                    }`}
                  >
                    {checked ? '✓' : ''}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-ink text-sm">{grp.name}</span>
                      <Badge variant="neutral">
                        {grp.options.length} option{grp.options.length === 1 ? '' : 's'}
                      </Badge>
                    </div>
                    {grp.options.length > 0 && (
                      <div className="text-xs text-ink-muted mt-1 line-clamp-1">
                        {grp.options.map((o) => o.name).join(', ')}
                      </div>
                    )}
                  </div>
                </Button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSave}
            isLoading={isSaving}
            disabled={isLoading}
          >
            Save Add-ons
          </Button>
        </div>
      </div>
    </Modal>
  );
};
