import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Button } from '@/atomic/atm.button';
import { IngredientPicker } from '@/app/components/shared/ingredient-picker.component';
import { useInventoryItemsUseCase } from '@/app/domain/inventory/use-inventory-items.use-case';
import { usePrepDefinitionsUseCase } from '@/app/domain/inventory/use-prep-definitions.use-case';
import { useUomsUseCase } from '@/app/domain/inventory/use-uoms.use-case';
import {
  useProductRecipeUseCase,
  useSaveProductRecipeUseCase,
} from '@/app/domain/inventory/use-product-recipe.use-case';
import type { InventoryItemModel, KitchenPrepDefinitionModel } from '@/app/models/inventory.model';
import toast from 'react-hot-toast';
import { PlusIcon, TrashIcon, CalculatorIcon } from '@heroicons/react/24/outline';

interface ProductRecipeModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any;
  branchId: number | string;
}

export const ProductRecipeModal: React.FC<ProductRecipeModalProps> = ({
  isOpen,
  onClose,
  product,
  branchId,
}) => {
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [showPicker, setShowPicker] = useState(false);

  const numericBranchId = isOpen && branchId ? Number(branchId) : 0;
  const { items: inventoryItems } = useInventoryItemsUseCase({ branchId: numericBranchId });
  const { prepDefinitions } = usePrepDefinitionsUseCase({ branchId: numericBranchId });
  const { uoms } = useUomsUseCase();

  const productId = product?._id || product?.id;
  const { data: existingRecipe = [] } = useProductRecipeUseCase(productId, isOpen && !!product);
  const saveRecipeMutation = useSaveProductRecipeUseCase(productId);

  const prepByOutputId = useMemo(() => {
    const byId = new Map<number, KitchenPrepDefinitionModel>();
    const byName = new Map<string, KitchenPrepDefinitionModel>();
    for (const p of prepDefinitions) {
      if (p.outputItemId) byId.set(Number(p.outputItemId), p);
      if (p.name) byName.set(p.name.trim().toLowerCase(), p);
    }
    return { byId, byName };
  }, [prepDefinitions]);

  const getPrepForItem = (item?: InventoryItemModel) => {
    if (!item || item.itemType !== 'PREPARED_ITEM') return undefined;
    return (
      prepByOutputId.byId.get(Number(item.id)) ??
      prepByOutputId.byName.get(item.name.trim().toLowerCase())
    );
  };

  useEffect(() => {
    if (existingRecipe.length > 0) {
      setIngredients(
        existingRecipe.map((r: any) => ({
          inventory_item_id: r.inventory_item_id,
          uom_id: r.uom_id,
          quantity: r.quantity,
          wastage_factor_percent: r.wastage_factor_percent || 0,
        }))
      );
      setShowPicker(false);
    } else {
      setIngredients([]);
      setShowPicker(true);
    }
  }, [existingRecipe, isOpen]);

  const handleSave = async () => {
    try {
      await saveRecipeMutation.mutateAsync({
        ingredients: ingredients.map((i) => ({
          inventory_item_id: Number(i.inventory_item_id),
          uom_id: Number(i.uom_id),
          quantity: Number(i.quantity),
          wastage_factor_percent: Number(i.wastage_factor_percent || 0),
        })),
      });
      toast.success('Dish recipe & costing saved successfully!');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save recipe');
    }
  };

  const handlePickIngredient = (item: InventoryItemModel, prep?: KitchenPrepDefinitionModel) => {
    if (ingredients.some((i) => Number(i.inventory_item_id) === Number(item.id))) return;
    const defaultUomId =
      prep?.uomId ?? item.dispenseUomId ?? item.uomId ?? uoms[0]?.id;
    setIngredients((prev) => [
      ...prev,
      {
        inventory_item_id: item.id,
        uom_id: defaultUomId,
        quantity: 1,
        wastage_factor_percent: 0,
      },
    ]);
  };

  const handleRemoveIngredient = (index: number) => {
    setIngredients(ingredients.filter((_, i) => i !== index));
  };

  const handleUpdateIngredient = (index: number, field: string, value: any) => {
    const updated = [...ingredients];
    updated[index] = { ...updated[index], [field]: value };
    setIngredients(updated);
  };

  const totalCost = ingredients.reduce((sum, ing) => {
    const item = inventoryItems.find((i) => i.id === Number(ing.inventory_item_id));
    const uom: any = uoms.find((u) => u.id === Number(ing.uom_id));
    if (!item) return sum;

    let effectiveUnitCost = Number(item.unitCost || 0);
    if (
      item.packSize &&
      item.dispenseUomId &&
      Number(ing.uom_id) === Number(item.dispenseUomId)
    ) {
      effectiveUnitCost = effectiveUnitCost / Number(item.packSize);
    }

    const factor = Number(uom?.conversionFactor ?? uom?.conversion_factor ?? 1);
    const wasteFactor = 1 + Number(ing.wastage_factor_percent || 0) / 100;
    return sum + Number(ing.quantity || 0) * factor * effectiveUnitCost * wasteFactor;
  }, 0);

  if (!product) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Recipe & Food Costing: ${product.name}`} maxWidth="max-w-2xl">
      <div className="space-y-4">
        {/* Cost Summary Banner */}
        <div className="p-3.5 rounded-2xl bg-primary-light/60 border border-primary-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center border border-primary-border">
              <CalculatorIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-ink-muted tracking-wider block">
                Calculated Food Cost (COGS)
              </span>
              <span className="text-xl font-black text-primary">Rs. {totalCost.toFixed(2)}</span>
            </div>
          </div>
          <span className="text-xs text-ink-muted font-semibold">
            {ingredients.length} ingredient{ingredients.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Ingredients Header + Toggle Picker */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Selected Ingredients
          </span>
          <Button
            type="button"
            variant={showPicker ? 'secondary' : 'primary'}
            size="sm"
            rounded="full"
            onClick={() => setShowPicker((prev) => !prev)}
            className="flex items-center gap-1.5 font-bold shadow-none"
          >
            <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{showPicker ? 'Hide Picker' : 'Add Ingredient'}</span>
          </Button>
        </div>

        {/* Searchable Grouped Ingredient Picker */}
        {showPicker && (
          <IngredientPicker
            items={inventoryItems}
            preps={prepDefinitions}
            selectedIds={ingredients.map((i) => Number(i.inventory_item_id))}
            defaultFilter="PREPPED"
            onSelect={handlePickIngredient}
            actionLabel="Add"
          />
        )}

        {/* Selected Ingredients List */}
        {ingredients.length === 0 ? (
          <div className="p-6 text-center bg-surface-muted rounded-2xl border border-dashed border-theme text-ink-muted text-xs">
            No ingredients selected yet. Use the search box above to add preps or raw materials.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {ingredients.map((ing, idx) => {
              const selectedItem = inventoryItems.find((i) => i.id === Number(ing.inventory_item_id));
              const prep = getPrepForItem(selectedItem);
              const selectedUom: any = uoms.find((u) => u.id === Number(ing.uom_id));

              // Restrict unit dropdown to the prep's own unit(s)
              const allowedUoms = (() => {
                if (!selectedItem || selectedItem.itemType !== 'PREPARED_ITEM') return uoms;
                const allowed = new Set(
                  [prep?.uomId, selectedItem.uomId, selectedItem.dispenseUomId]
                    .filter((id): id is number => id != null)
                    .map(Number)
                );
                return allowed.size > 0 ? uoms.filter((u) => allowed.has(Number(u.id))) : uoms;
              })();

              let itemEffectiveCost = Number(selectedItem?.unitCost || 0);
              if (
                selectedItem?.packSize &&
                selectedItem?.dispenseUomId &&
                Number(ing.uom_id) === Number(selectedItem.dispenseUomId)
              ) {
                itemEffectiveCost = itemEffectiveCost / Number(selectedItem.packSize);
              }

              const estimatedCost =
                Number(ing.quantity || 0) *
                Number(selectedUom?.conversionFactor ?? selectedUom?.conversion_factor ?? 1) *
                itemEffectiveCost *
                (1 + Number(ing.wastage_factor_percent || 0) / 100);

              return (
                <div
                  key={`${ing.inventory_item_id}-${idx}`}
                  className="p-3 bg-surface-muted rounded-2xl border border-theme space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    {/* Ingredient Name + Parent Raw Material */}
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm text-ink truncate">
                        {selectedItem?.name || `Item #${ing.inventory_item_id}`}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {prep?.baseRawItemName
                          ? `Prepped from ${prep.baseRawItemName}`
                          : selectedItem?.itemType === 'PREPARED_ITEM'
                            ? 'Kitchen Prep'
                            : 'Raw Material'}
                        {selectedItem && Number(selectedItem.currentStock) < 0 && (
                          <span className="text-danger font-bold ml-2">
                            • Stock: {Number(selectedItem.currentStock).toFixed(0)} {selectedUom?.symbol || ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Qty + Locked Unit + Remove */}
                    <div className="flex items-center gap-2 shrink-0">
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Qty"
                        value={ing.quantity}
                        onChange={(e) => handleUpdateIngredient(idx, 'quantity', Number(e.target.value))}
                        className="w-20 text-xs font-semibold p-2 rounded-xl"
                      />
                      <Select
                        value={ing.uom_id}
                        onChange={(e) => handleUpdateIngredient(idx, 'uom_id', Number(e.target.value))}
                        className="w-28 text-xs font-semibold py-2 rounded-xl"
                        options={allowedUoms.map((u: any) => ({
                          value: u.id,
                          label: u.symbol,
                        }))}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveIngredient(idx)}
                        className="p-2 text-danger hover:bg-danger-bg/40 rounded-lg"
                        title="Remove ingredient"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-ink-muted pt-1 border-t border-theme">
                    <span>
                      Rate: Rs. {itemEffectiveCost.toFixed(2)} / {selectedUom?.symbol || 'unit'}
                    </span>
                    <span className="font-bold text-primary">Subtotal: Rs. {estimatedCost.toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3 pt-2">
          <Button
            type="button"
            variant="secondary"
            rounded="full"
            onClick={onClose}
            className="flex-1 font-bold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            rounded="full"
            disabled={saveRecipeMutation.isPending}
            isLoading={saveRecipeMutation.isPending}
            onClick={handleSave}
            className="flex-1 font-bold shadow-none"
          >
            Save Recipe & Cost
          </Button>
        </div>
      </div>
    </Modal>
  );
};
