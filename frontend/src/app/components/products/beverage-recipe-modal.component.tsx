import React, { useState, useEffect } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { useUomsUseCase } from '@/app/domain/inventory/use-uoms.use-case';
import {
  useProductRecipeUseCase,
  useSaveProductRecipeUseCase,
} from '@/app/domain/inventory/use-product-recipe.use-case';
import toast from 'react-hot-toast';
import type { BarDispenseRuleModel } from '@/app/models/bar-rule.model';
import type { InventoryItemModel } from '@/app/models/inventory.model';
import {
  PlusIcon,
  TrashIcon,
  CalculatorIcon,
  SparklesIcon,
  BeakerIcon,
} from '@heroicons/react/24/outline';

export interface BeverageRecipeModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: any;
  branchId: number | string;
  inventoryItems: InventoryItemModel[];
  barRules: BarDispenseRuleModel[];
}

export const BeverageRecipeModal: React.FC<BeverageRecipeModalProps> = ({
  isOpen,
  onClose,
  product,
  branchId: _branchId,
  inventoryItems,
  barRules,
}) => {
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [glassware, setGlassware] = useState<string>('Highball Glass (350ml)');
  const [iceProfile, setIceProfile] = useState<string>('Cubed Ice (75% Fill)');
  const [garnish, setGarnish] = useState<string>('');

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
      toast.success('Beverage recipe & pour costing saved!');
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save beverage recipe');
    }
  };

  const beverageInventoryItems = React.useMemo(() => {
    const usedIds = new Set(ingredients.map((ing) => Number(ing.inventory_item_id)));
    return inventoryItems.filter(
      (item) =>
        item.itemType === 'BAR_BEVERAGE' ||
        item.itemType === 'DIRECT_RESALE' ||
        Boolean(item.packSize && Number(item.packSize) > 0) ||
        usedIds.has(item.id)
    );
  }, [inventoryItems, ingredients]);

  const mlUom = uoms.find((u: any) => u.symbol.toLowerCase() === 'ml') || uoms[0];

  const handleAddIngredient = () => {
    if (beverageInventoryItems.length === 0 || uoms.length === 0) {
      toast.error('Please add a Retail / Bar Beverage item in Inventory first.');
      return;
    }
    const defaultItem = beverageInventoryItems[0];
    setIngredients([
      ...ingredients,
      {
        inventory_item_id: defaultItem.id,
        uom_id: defaultItem.dispenseUomId || (defaultItem as any).dispense_uom_id || mlUom?.id || uoms[0].id,
        quantity: 100, // 100 ml default for beverage mixes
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

  // Live dynamic pour cost calculation
  const totalCost = ingredients.reduce((sum, ing) => {
    const item = inventoryItems.find((i: any) => i.id === Number(ing.inventory_item_id));
    const uom = uoms.find((u: any) => u.id === Number(ing.uom_id));
    if (!item) return sum;

    let effectiveUnitCost = Number(item.unitCost || 0);

    // Check if item has a global bar rule
    const rule = barRules.find(
      (r) =>
        r.primaryInventoryItemId === item.id ||
        r.fallbackInventoryItemId === item.id ||
        r.beverageName.toLowerCase() === item.name.toLowerCase()
    );

    const ruledItem = rule?.primaryInventoryItemId
      ? inventoryItems.find((i) => i.id === rule.primaryInventoryItemId) || item
      : item;

    const packSize = ruledItem.packSize || (ruledItem as any).pack_size;
    if (packSize && Number(packSize) > 0) {
      effectiveUnitCost = Number(ruledItem.unitCost || (ruledItem as any).unit_cost || 0) / Number(packSize);
    }

    const factor = Number((uom as any)?.conversionFactor ?? (uom as any)?.conversion_factor ?? 1);
    const wasteFactor = 1 + Number(ing.wastage_factor_percent || 0) / 100;
    const itemCost = Number(ing.quantity || 0) * factor * effectiveUnitCost * wasteFactor;
    return sum + itemCost;
  }, 0);

  const sellingPrice = Number(product?.price || product?.selling_price || 0);
  const pourCostPercent = sellingPrice > 0 ? (totalCost / sellingPrice) * 100 : 0;

  if (!product) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Mixology Recipe & Pour Costing: ${product.name}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Costing & Pour Metric Banner */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center border border-primary-border shrink-0">
              <CalculatorIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-ink-muted tracking-wider block">Pour Cost (COGS)</span>
              <span className="text-lg font-black text-ink">Rs. {totalCost.toFixed(2)}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-light text-primary flex items-center justify-center border border-primary-border shrink-0">
              <BeakerIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-ink-muted tracking-wider block">Menu Selling Price</span>
              <span className="text-lg font-black text-ink">
                Rs. {sellingPrice.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              pourCostPercent > 35
                ? 'bg-rose-50 text-rose-600 border-rose-200'
                : 'bg-success-bg/70 text-success-text border-success-border'
            }`}>
              <SparklesIcon className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-ink-muted tracking-wider block">Pour Cost %</span>
              <span className={`text-lg font-black ${
                pourCostPercent > 35 ? 'text-danger' : 'text-success'
              }`}>
                {pourCostPercent.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>

        {/* Bar Specs / Glassware & Ice */}
        <div className="p-4 rounded-2xl bg-surface-muted border border-theme space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted block">
            Bar Service Specifications
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Recommended Glassware"
              value={glassware}
              onChange={(e) => setGlassware(e.target.value)}
              className="text-xs font-semibold p-2 rounded-xl"
              options={[
                { value: 'Highball Glass (350ml)', label: 'Highball Glass (350ml)' },
                { value: 'Rocks / Old Fashioned Glass (300ml)', label: 'Rocks Glass (300ml)' },
                { value: 'Coupe / Martini Glass (200ml)', label: 'Coupe / Martini (200ml)' },
                { value: 'Collins Glass (400ml)', label: 'Collins Glass (400ml)' },
                { value: 'Shot Glass (30ml / 60ml)', label: 'Shot Glass (30ml / 60ml)' },
                { value: 'Hurricane Glass (450ml)', label: 'Hurricane Glass (450ml)' },
                { value: 'Mug / Hot Cup', label: 'Mug / Hot Cup' },
              ]}
            />

            <Select
              label="Ice Profile"
              value={iceProfile}
              onChange={(e) => setIceProfile(e.target.value)}
              className="text-xs font-semibold p-2 rounded-xl"
              options={[
                { value: 'Cubed Ice (75% Fill)', label: 'Cubed Ice (75% Fill)' },
                { value: 'Crushed Ice (Full Fill)', label: 'Crushed Ice (Full Fill)' },
                { value: 'Large Clear Sphere / Cube', label: 'Large Clear Sphere / Cube' },
                { value: 'Neat (No Ice)', label: 'Neat (No Ice)' },
                { value: 'Chilled (Strained)', label: 'Chilled (Strained)' },
              ]}
            />

            <Input
              label="Garnish & Serving Notes"
              type="text"
              placeholder="e.g. Mint sprig & lime wheel"
              value={garnish}
              onChange={(e) => setGarnish(e.target.value)}
              className="text-xs font-semibold p-2 rounded-xl"
            />
          </div>
        </div>

        {/* Liquid Ingredients List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Pour Ingredients & Mixers ({ingredients.length})
            </span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              rounded="full"
              onClick={handleAddIngredient}
              className="flex items-center gap-1.5 font-bold shadow-none"
            >
              <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Liquid Ingredient</span>
            </Button>
          </div>

          {ingredients.length === 0 ? (
            <div className="p-8 text-center bg-surface-muted rounded-2xl border border-dashed border-theme text-ink-muted text-xs">
              No pour ingredients added yet. Click "Add Liquid Ingredient" to link stocked bottles (e.g. Coca-Cola, Rum, Vodka, Tonic, Syrups).
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {ingredients.map((ing, idx) => {
                const selectedItem = inventoryItems.find((i: any) => i.id === Number(ing.inventory_item_id));
                const selectedUom = uoms.find((u: any) => u.id === Number(ing.uom_id));

                // Find if a Global Bar Rule governs this liquid
                const matchedRule = barRules.find(
                  (r) =>
                    r.primaryInventoryItemId === selectedItem?.id ||
                    r.fallbackInventoryItemId === selectedItem?.id ||
                    (selectedItem && r.beverageName.toLowerCase() === selectedItem.name.toLowerCase())
                );

                const ruledItem = matchedRule?.primaryInventoryItemId
                  ? inventoryItems.find((i) => i.id === matchedRule.primaryInventoryItemId) || selectedItem
                  : selectedItem;

                const packSize = ruledItem?.packSize || (ruledItem as any)?.pack_size;
                let effectiveCostPerMl = Number(ruledItem?.unitCost || (ruledItem as any)?.unit_cost || 0);
                if (packSize && Number(packSize) > 0) {
                  effectiveCostPerMl = effectiveCostPerMl / Number(packSize);
                }

                const estimatedCost =
                  Number(ing.quantity || 0) *
                  Number((selectedUom as any)?.conversionFactor ?? (selectedUom as any)?.conversion_factor ?? 1) *
                  effectiveCostPerMl *
                  (1 + Number(ing.wastage_factor_percent || 0) / 100);

                return (
                  <div
                    key={idx}
                    className="p-3 bg-surface-muted rounded-2xl border border-theme space-y-2.5"
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      {/* Item Selector */}
                      <div className="col-span-5">
                        <Select
                          value={ing.inventory_item_id}
                          onChange={(e) => {
                            const newId = Number(e.target.value);
                            const found = inventoryItems.find((i: any) => i.id === newId);
                            if (found?.dispenseUomId || (found as any)?.dispense_uom_id) {
                              const updated = [...ingredients];
                              updated[idx] = {
                                ...updated[idx],
                                inventory_item_id: newId,
                                uom_id: found.dispenseUomId || (found as any).dispense_uom_id,
                                quantity: updated[idx].quantity || 100,
                              };
                              setIngredients(updated);
                            } else {
                              handleUpdateIngredient(idx, 'inventory_item_id', newId);
                            }
                          }}
                          className="text-xs font-semibold py-2 rounded-xl"
                          options={beverageInventoryItems.map((item: any) => ({
                            value: item.id,
                            label: `${item.name}${item.packSize ? ` (${item.packSize} ${item.dispenseUomSymbol || 'ml'})` : ''}`,
                          }))}
                        />
                      </div>

                      {/* Quantity */}
                      <div className="col-span-2">
                        <Input
                          type="number"
                          step="1"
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

                    {/* Active Bar Rule & Cost Preview Banner */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-ink-muted pt-1.5 border-t border-theme gap-1.5">
                      {matchedRule ? (
                        <div className="flex items-center gap-1.5 text-primary font-medium">
                          <SparklesIcon className="w-3.5 h-3.5 text-primary" />
                          <span>
                            Global Rule: Prioritizes <strong>{matchedRule.primaryItemName}</strong>
                            {matchedRule.primaryBottleBreakdown?.hasOpenUnit && (
                              <span> ({matchedRule.primaryBottleBreakdown.openUnitRemaining.toFixed(0)} ml open)</span>
                            )}
                          </span>
                        </div>
                      ) : (
                        <span className="text-ink-muted">
                          Cost: Rs. {effectiveCostPerMl.toFixed(3)} / {selectedUom?.symbol || 'unit'}
                        </span>
                      )}

                      <span className="font-extrabold text-primary self-end sm:self-auto">
                        Subtotal: Rs. {estimatedCost.toFixed(2)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pt-3 border-t border-theme">
          <Button
            type="button"
            variant="secondary"
            rounded="full"
            onClick={onClose}
            className="font-bold shadow-none"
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
            className="font-bold shadow-none"
          >
            Save Mixology Recipe
          </Button>
        </div>
      </div>
    </Modal>
  );
};
