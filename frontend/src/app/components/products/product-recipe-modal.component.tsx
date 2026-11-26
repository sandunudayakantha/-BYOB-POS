import React, { useState, useEffect } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { useInventoryItemsUseCase } from '@/app/domain/inventory/use-inventory-items.use-case';
import { useUomsUseCase } from '@/app/domain/inventory/use-uoms.use-case';
import {
  useProductRecipeUseCase,
  useSaveProductRecipeUseCase,
} from '@/app/domain/inventory/use-product-recipe.use-case';
import toast from 'react-hot-toast';
import { Button } from '@/atomic/atm.button';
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

  const { items: inventoryItems } = useInventoryItemsUseCase({
    branchId: isOpen && branchId ? Number(branchId) : 0,
  });
  const { uoms } = useUomsUseCase();
  const productId = product?._id || product?.id;
  const { data: existingRecipe = [] } = useProductRecipeUseCase(productId, isOpen && !!product);
  const saveRecipeMutation = useSaveProductRecipeUseCase(productId);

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
    } else {
      setIngredients([]);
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

  const handleAddIngredient = () => {
    if (inventoryItems.length === 0 || uoms.length === 0) {
      toast.error('Please configure inventory items and units first.');
      return;
    }
    const defaultItem = inventoryItems[0];
    const defaultUomId = defaultItem.dispenseUomId || defaultItem.uomId || uoms[0].id;
    setIngredients([
      ...ingredients,
      {
        inventory_item_id: defaultItem.id,
        uom_id: defaultUomId,
        quantity: 1,
        wastage_factor_percent: 0,
      }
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

  // Calculate live dynamic food cost
  const totalCost = ingredients.reduce((sum, ing) => {
    const item = inventoryItems.find((i) => i.id === Number(ing.inventory_item_id));
    const uom: any = uoms.find((u) => u.id === Number(ing.uom_id));
    if (!item) return sum;

    let effectiveUnitCost = Number(item.unitCost || 0);
    // If dispensing from a bar beverage package in liquid units (e.g. ml from bottle)
    if (
      item.packSize &&
      item.dispenseUomId &&
      Number(ing.uom_id) === Number(item.dispenseUomId)
    ) {
      effectiveUnitCost = effectiveUnitCost / Number(item.packSize);
    }

    const factor = Number(uom?.conversionFactor ?? uom?.conversion_factor ?? 1);
    const wasteFactor = 1 + Number(ing.wastage_factor_percent || 0) / 100;
    const itemCost = Number(ing.quantity || 0) * factor * effectiveUnitCost * wasteFactor;
    return sum + itemCost;
  }, 0);

  if (!product) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Recipe & Food Costing: ${product.name}`}>
      <div className="space-y-5">
        {/* Cost Summary Banner */}
        <div className="p-4 rounded-2xl bg-primary-light/60 border border-primary-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center border border-primary-border">
              <CalculatorIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-ink-muted tracking-wider block">Calculated Food Cost (COGS)</span>
              <span className="text-xl font-black text-primary">Rs. {totalCost.toFixed(2)}</span>
            </div>
          </div>
          <span className="text-xs text-slate-500 font-semibold">{ingredients.length} Ingredients</span>
        </div>

        {/* Recipe Ingredients List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Ingredients & Prepped Items</span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              rounded="full"
              onClick={handleAddIngredient}
              className="flex items-center gap-1.5 px-3 py-1.5 font-bold text-xs shadow-none"
            >
              <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Ingredient</span>
            </Button>
          </div>

          {ingredients.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-slate-500 text-xs">
              No recipe ingredients defined yet. Click "Add Ingredient" to connect raw stock or kitchen preps (e.g. Diced Chicken, Eggs, Rice).
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {ingredients.map((ing, idx) => {
                const selectedItem = inventoryItems.find((i) => i.id === Number(ing.inventory_item_id));
                const selectedUom: any = uoms.find((u) => u.id === Number(ing.uom_id));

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
                  <div key={idx} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      {/* Item Selector */}
                      <div className="col-span-5">
                        <Select
                          value={ing.inventory_item_id}
                          onChange={(e) => {
                            const newId = Number(e.target.value);
                            const found: any = inventoryItems.find((i: any) => i.id === newId);
                            const updated = [...ingredients];
                            if (found?.dispense_uom_id) {
                              updated[idx] = {
                                ...updated[idx],
                                inventory_item_id: newId,
                                uom_id: found.dispense_uom_id,
                                quantity: updated[idx].quantity || 100,
                              };
                            } else {
                              updated[idx] = {
                                ...updated[idx],
                                inventory_item_id: newId,
                                uom_id: found?.uom_id || updated[idx].uom_id || uoms[0]?.id,
                              };
                            }
                            setIngredients(updated);
                          }}
                          className="text-xs font-semibold py-2 rounded-xl"
                          options={inventoryItems.map((item: any) => ({
                            value: item.id,
                            label: `${item.name} (${
                              item.item_type === 'BAR_BEVERAGE'
                                ? 'Bar Liquid'
                                : item.item_type === 'DIRECT_RESALE'
                                ? 'Resale'
                                : item.item_type === 'RAW_MATERIAL'
                                ? 'Raw'
                                : 'Prepped'
                            })`,
                          }))}
                        />
                      </div>

                      {/* Quantity */}
                      <div className="col-span-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Qty"
                          value={ing.quantity}
                          onChange={(e) => handleUpdateIngredient(idx, 'quantity', Number(e.target.value))}
                          className="text-xs font-semibold p-2 rounded-xl"
                        />
                      </div>

                      {/* UOM */}
                      <div className="col-span-3">
                        <Select
                          value={ing.uom_id}
                          onChange={(e) => handleUpdateIngredient(idx, 'uom_id', Number(e.target.value))}
                          className="text-xs font-semibold py-2 rounded-xl"
                          options={uoms.map((u: any) => ({
                            value: u.id,
                            label: `${u.symbol} (${u.name})`,
                          }))}
                        />
                      </div>

                      {/* Delete */}
                      <div className="col-span-2 flex items-center justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveIngredient(idx)}
                          className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                          title="Remove ingredient"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                      <span>
                        Cost Rate: Rs. {itemEffectiveCost.toFixed(3)} / {selectedUom?.symbol || 'unit'}
                      </span>
                      <span className="font-bold text-primary">Subtotal: Rs. {estimatedCost.toFixed(2)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-3">
          <Button
            type="button"
            variant="secondary"
            rounded="full"
            onClick={onClose}
            className="flex-1 py-2.5 font-bold text-xs"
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
            className="flex-1 py-2.5 font-bold text-xs shadow-none"
          >
            Save Recipe & Cost
          </Button>
        </div>
      </div>
    </Modal>
  );
};
