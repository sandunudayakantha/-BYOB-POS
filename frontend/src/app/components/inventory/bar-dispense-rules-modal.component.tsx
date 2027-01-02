import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import { apiClient } from '@/app/core/http/api-client';
import { PrintStationsPicker } from '@/app/components/products/print-stations-picker.component';
import { useCategoriesUseCase } from '@/app/domain/products/use-categories.use-case';
import type { BarDispenseRuleModel } from '@/app/models/bar-rule.model';
import type { InventoryItemModel } from '@/app/models/inventory.model';
import {
  SparklesIcon,
  BeakerIcon,
  TrashIcon,
  PencilSquareIcon,
  PlusIcon,
  CheckCircleIcon,
  CurrencyDollarIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

export interface BarDispenseRulesModalProps {
  isOpen: boolean;
  branchId: number | string;
  rules: BarDispenseRuleModel[];
  inventoryItems: InventoryItemModel[];
  onClose: () => void;
  onCreateRule: (payload: any) => Promise<any>;
  onUpdateRule: (params: { ruleId: number; payload: any }) => Promise<any>;
  onDeleteRule: (ruleId: number) => Promise<any>;
  isCreating: boolean;
  isUpdating: boolean;
}

export const BarDispenseRulesModal: React.FC<BarDispenseRulesModalProps> = ({
  isOpen,
  branchId,
  rules,
  inventoryItems,
  onClose,
  onCreateRule,
  onUpdateRule,
  onDeleteRule,
  isCreating,
  isUpdating,
}) => {
  const queryClient = useQueryClient();
  const { categories } = useCategoriesUseCase({ branchId: String(branchId || '') });
  const beverageCategories = categories.filter(
    (c) => c.categoryType === 'BEVERAGE' || c.categoryType === 'BOTH'
  );
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const { confirm, confirmDialog } = useConfirmAction();
  const [isAddingNew, setIsAddingNew] = useState(false);

  // Sync POS Shot Items panel state
  const [syncRule, setSyncRule] = useState<BarDispenseRuleModel | null>(null);
  const [syncCategoryId, setSyncCategoryId] = useState('');
  const [syncPrintStations, setSyncPrintStations] = useState<string[]>(['BOT']);
  const [syncShots, setSyncShots] = useState<
    Array<{ name: string; volumeMl: number; price: string; selected: boolean }>
  >([]);
  const [isSyncingShots, setIsSyncingShots] = useState(false);

  const openSyncShots = (rule: BarDispenseRuleModel) => {
    const initial: Array<{ name: string; volumeMl: number; price: string; selected: boolean }> = [];
    if (Number(rule.shotSingleMl) > 0) {
      initial.push({ name: 'Single Shot', volumeMl: Number(rule.shotSingleMl), price: '', selected: true });
    }
    if (Number(rule.shotDoubleMl) > 0) {
      initial.push({ name: 'Double Shot', volumeMl: Number(rule.shotDoubleMl), price: '', selected: true });
    }
    (rule.customShots || []).forEach((s) => {
      if (Number(s.volumeMl) > 0 && s.name?.trim()) {
        initial.push({ name: s.name.trim(), volumeMl: Number(s.volumeMl), price: '', selected: true });
      }
    });
    setSyncShots(initial);
    setSyncCategoryId(
      beverageCategories[0] ? String(beverageCategories[0].id || (beverageCategories[0] as any)._id) : ''
    );
    setSyncPrintStations(['BOT']);
    setSyncRule(rule);
  };

  const handleSyncShotItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syncRule) return;
    const validShots = syncShots
      .filter((s) => s.selected && s.volumeMl > 0)
      .map((s) => ({
        name: s.name,
        volume_ml: s.volumeMl,
        price: s.price.trim() && Number(s.price) > 0 ? Number(s.price) : null,
      }));
    if (validShots.length === 0) {
      toast.error('Select at least one shot size to create/sync.');
      return;
    }
    setIsSyncingShots(true);
    try {
      const res: any = await apiClient.post(
        `/inventory/bar-rules/${syncRule.id}/generate-pos-items`,
        {
          category_id: syncCategoryId ? Number(syncCategoryId) : undefined,
          print_stations: syncPrintStations,
          shots: validShots,
        }
      );
      const data = res?.data?.data || res?.data || res;
      toast.success(
        `Synced ${validShots.length} shot item(s)${data?.menu_name ? ` to ${data.menu_name}` : ''}!`
      );
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['ownerProducts'] });
      queryClient.invalidateQueries({ queryKey: ['branchProductsAll'] });
      setSyncRule(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to sync POS shot items');
    } finally {
      setIsSyncingShots(false);
    }
  };

  // Form states
  const [beverageName, setBeverageName] = useState('');
  const [brandGroup, setBrandGroup] = useState('');
  const [primaryItemId, setPrimaryItemId] = useState<string>('');
  const [fallbackItemId, setFallbackItemId] = useState<string>('');
  const [shotSingleMl, setShotSingleMl] = useState<string>('25');
  const [shotDoubleMl, setShotDoubleMl] = useState<string>('50');
  const [customShots, setCustomShots] = useState<Array<{ name: string; volumeMl: string }>>([]);
  const [notes, setNotes] = useState('');

  // Candidates for liquid dispensing (items with pack size or beverage type)
  const beverageItemCandidates = inventoryItems.filter(
    (i) => i.itemType === 'BAR_BEVERAGE' || i.itemType === 'DIRECT_RESALE' || (i.packSize && i.packSize > 0)
  );

  const resetForm = () => {
    setEditingRuleId(null);
    setIsAddingNew(false);
    setBeverageName('');
    setBrandGroup('');
    setPrimaryItemId('');
    setFallbackItemId('');
    setShotSingleMl('25');
    setShotDoubleMl('50');
    setCustomShots([]);
    setNotes('');
  };

  const handleStartEdit = (rule: BarDispenseRuleModel) => {
    setEditingRuleId(rule.id);
    setIsAddingNew(true);
    setBeverageName(rule.beverageName);
    setBrandGroup(rule.brandGroup || '');
    setPrimaryItemId(String(rule.primaryInventoryItemId));
    setFallbackItemId(rule.fallbackInventoryItemId ? String(rule.fallbackInventoryItemId) : '');
    setShotSingleMl(String(rule.shotSingleMl || 25));
    setShotDoubleMl(String(rule.shotDoubleMl || 50));
    setCustomShots(
      (rule.customShots || []).map((s) => ({
        name: s.name,
        volumeMl: String(s.volumeMl),
      }))
    );
    setNotes(rule.notes || '');
  };

  const handleAddCustomShot = () => {
    setCustomShots((prev) => [...prev, { name: '', volumeMl: '30' }]);
  };

  const handleUpdateCustomShot = (
    index: number,
    field: 'name' | 'volumeMl',
    value: string
  ) => {
    setCustomShots((prev) =>
      prev.map((shot, i) => (i === index ? { ...shot, [field]: value } : shot))
    );
  };

  const handleRemoveCustomShot = (index: number) => {
    setCustomShots((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!beverageName.trim() || !primaryItemId) {
      toast.error('Please provide a beverage name and select a primary bottle size.');
      return;
    }

    const hasInvalidCustomShot = customShots.some(
      (s) => !s.name.trim() || !s.volumeMl || Number(s.volumeMl) <= 0
    );
    if (hasInvalidCustomShot) {
      toast.error('Each custom shot must have a name and a volume greater than 0 ml.');
      return;
    }

    const formattedCustomShots = customShots.map((s) => ({
      name: s.name.trim(),
      volume_ml: Number(s.volumeMl),
    }));

    try {
      if (editingRuleId) {
        await onUpdateRule({
          ruleId: editingRuleId,
          payload: {
            beverage_name: beverageName.trim(),
            brand_group: brandGroup.trim() || undefined,
            primary_inventory_item_id: Number(primaryItemId),
            fallback_inventory_item_id: fallbackItemId ? Number(fallbackItemId) : undefined,
            shot_single_ml: Number(shotSingleMl) || 25,
            shot_double_ml: Number(shotDoubleMl) || 50,
            custom_shots: formattedCustomShots,
            notes: notes.trim() || undefined,
          },
        });
        toast.success('Global bar dispense rule updated!');
      } else {
        await onCreateRule({
          beverage_name: beverageName.trim(),
          brand_group: brandGroup.trim() || undefined,
          primary_inventory_item_id: Number(primaryItemId),
          fallback_inventory_item_id: fallbackItemId ? Number(fallbackItemId) : undefined,
          shot_single_ml: Number(shotSingleMl) || 25,
          shot_double_ml: Number(shotDoubleMl) || 50,
          custom_shots: formattedCustomShots,
          notes: notes.trim() || undefined,
          is_active: true,
        });
        toast.success('Global bar dispense rule created!');
      }
      resetForm();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save bar dispense rule');
    }
  };

  const handleDelete = (ruleId: number, name: string) => {
    confirm({
      title: 'Delete Bar Dispense Rule',
      message: `Delete global bar dispense rule for "${name}"?`,
      confirmLabel: 'Delete',
      loadingLabel: 'Deleting...',
      variant: 'danger',
      successMessage: `Rule for "${name}" removed.`,
      errorMessage: 'Failed to delete rule.',
      onConfirm: async () => {
        await onDeleteRule(ruleId);
      },
    });
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        resetForm();
        onClose();
      }}
      title="Global Bar Dispense & Bottle Opening Settings"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Banner */}
        <div className="p-4 rounded-2xl bg-warning-bg/60 border border-warning-border text-xs text-ink-secondary flex items-start gap-3">
          <SparklesIcon className="w-5 h-5 text-warning shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-ink">
              Automated Bottle Uncapping Rules for Mocktails, Cocktails & Shots
            </p>
            <p className="text-ink-muted">
              When orders for mocktails, cocktails, or alcohol shots are billed on the POS, the system automatically checks this rule to know which bottle capacity (e.g. 1L vs 500ml) to crack open from sealed stock.
            </p>
          </div>
        </div>

        {/* Action Bar */}
        {!isAddingNew && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Active Beverage Pouring Rules ({rules.length})
            </span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              rounded="full"
              onClick={() => {
                resetForm();
                setIsAddingNew(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold shadow-none"
            >
              <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add Bottle Rule</span>
            </Button>
          </div>
        )}

        {/* Add/Edit Rule Form */}
        {isAddingNew ? (
          <form onSubmit={handleSubmit} className="p-5 rounded-2xl bg-surface-muted border border-theme space-y-4">
            <div className="flex items-center justify-between border-b border-theme pb-3">
              <span className="text-xs font-extrabold text-ink flex items-center gap-2">
                <BeakerIcon className="w-4 h-4 text-info" />
                <span>{editingRuleId ? `Edit Rule: ${beverageName}` : 'New Beverage Dispense Rule'}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
                className="text-ink-muted hover:text-ink"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Beverage / Brand Name"
                placeholder="e.g. Coca-Cola, Absolut Vodka, Bacardi Rum"
                value={beverageName}
                onChange={(e) => setBeverageName(e.target.value)}
                required
              />
              <Input
                label="Brand Group / Family (Optional)"
                placeholder="e.g. coca_cola, vodka_absolut"
                value={brandGroup}
                onChange={(e) => setBrandGroup(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Primary Packaging Bottle (Ruled to Open)"
                value={primaryItemId}
                onChange={(e) => setPrimaryItemId(e.target.value)}
                options={[
                  { value: '', label: 'Select stocked bottle capacity...' },
                  ...beverageItemCandidates.map((i) => ({
                    value: i.id,
                    label: `${i.name} (Stock: ${Number(i.currentStock).toFixed(2)} ${i.uomSymbol}${
                      i.packSize ? ` • ${i.packSize} ${i.dispenseUomSymbol || 'ml'}` : ''
                    })`,
                  })),
                ]}
                required
              />

              <Select
                label="Fallback Bottle (If Primary is Out of Stock)"
                value={fallbackItemId}
                onChange={(e) => setFallbackItemId(e.target.value)}
                options={[
                  { value: '', label: 'None (Alert when primary is empty)' },
                  ...beverageItemCandidates
                    .filter((i) => String(i.id) !== primaryItemId)
                    .map((i) => ({
                      value: i.id,
                      label: `${i.name} (${Number(i.currentStock).toFixed(2)} ${i.uomSymbol})`,
                    })),
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Standard Single Shot (ml)"
                type="number"
                step="1"
                min="1"
                value={shotSingleMl}
                onChange={(e) => setShotSingleMl(e.target.value)}
                placeholder="25"
              />
              <Input
                label="Standard Double Shot (ml)"
                type="number"
                step="1"
                min="1"
                value={shotDoubleMl}
                onChange={(e) => setShotDoubleMl(e.target.value)}
                placeholder="50"
              />
            </div>

            {/* Custom Shots Section */}
            <div className="p-3.5 rounded-xl bg-surface border border-theme space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-ink block">
                    Custom Shots &amp; Pour Volumes
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    Add extra pour sizes like Large (60ml), Neat (30ml), or Carafe (500ml).
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  rounded="full"
                  onClick={handleAddCustomShot}
                >
                  <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Add Custom Shot</span>
                </Button>
              </div>

              {customShots.length > 0 && (
                <div className="space-y-2">
                  {customShots.map((shot, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-7">
                        <Input
                          label={idx === 0 ? 'Shot Name' : undefined}
                          placeholder="e.g. Large, Neat, Pitcher"
                          value={shot.name}
                          onChange={(e) => handleUpdateCustomShot(idx, 'name', e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-span-4">
                        <Input
                          label={idx === 0 ? 'Volume (ml)' : undefined}
                          type="number"
                          step="1"
                          min="1"
                          placeholder="60"
                          value={shot.volumeMl}
                          onChange={(e) => handleUpdateCustomShot(idx, 'volumeMl', e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-span-1 flex justify-end pb-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveCustomShot(idx)}
                          className="text-danger hover:bg-danger-bg"
                          title="Remove custom shot"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Input
              label="Bar Operation Notes"
              placeholder="e.g. Keep open bottle on speed rail at under 5°C"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                rounded="full"
                onClick={resetForm}
                className="font-bold shadow-none"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                rounded="full"
                disabled={isCreating || isUpdating}
                isLoading={isCreating || isUpdating}
                className="font-bold shadow-none"
              >
                {editingRuleId ? 'Save Changes' : 'Create Rule'}
              </Button>
            </div>
          </form>
        ) : null}

        {/* Existing Rules List */}
        {rules.length === 0 && !isAddingNew ? (
          <div className="p-8 text-center bg-surface-muted rounded-2xl border border-dashed border-theme text-ink-muted text-xs">
            No global bar dispense rules configured yet. Click "Add Bottle Rule" to set default pouring bottles for soft drinks, sodas, and spirits.
          </div>
        ) : (
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {rules.map((rule) => {
              const pBreakdown = rule.primaryBottleBreakdown;
              return (
                <div
                  key={rule.id}
                  className="p-4 rounded-2xl bg-surface border border-theme shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-ink">
                        {rule.beverageName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-info-text bg-info-bg px-2 py-0.5 rounded-full border border-info-border">
                        <CheckCircleIcon className="w-3 h-3" />
                        Rule Active
                      </span>
                    </div>

                    <div className="text-xs text-ink-muted flex flex-wrap items-center gap-3">
                      <span>
                        Primary Bottle:{' '}
                        <strong className="text-ink">
                          {rule.primaryItemName}
                          {rule.primaryPackSize ? ` (${rule.primaryPackSize} ${rule.primaryDispenseUomSymbol || 'ml'})` : ''}
                        </strong>
                      </span>
                      {rule.fallbackItemName && (
                        <span>
                          Fallback:{' '}
                          <strong className="text-ink-secondary">
                            {rule.fallbackItemName}
                          </strong>
                        </span>
                      )}
                      <span>
                        Shots: <strong>{rule.shotSingleMl}ml / {rule.shotDoubleMl}ml</strong>
                        {rule.customShots && rule.customShots.length > 0 && (
                          <>
                            {' • '}
                            {rule.customShots
                              .map((s) => `${s.name}: ${s.volumeMl}ml`)
                              .join(' • ')}
                          </>
                        )}
                      </span>
                    </div>

                    {/* Open Bottle Status Pill */}
                    {pBreakdown && (
                      <div className="flex items-center gap-2 pt-1 text-[11px] text-ink-muted">
                        <span>📦 {pBreakdown.sealedUnits} Sealed</span>
                        <span>•</span>
                        {pBreakdown.hasOpenUnit ? (
                          <span className="text-info-text font-semibold flex items-center gap-1">
                            🍷 Open: {pBreakdown.openUnitRemaining.toFixed(0)} {rule.primaryDispenseUomSymbol || 'ml'} ({pBreakdown.openUnitPercent.toFixed(0)}%)
                          </span>
                        ) : (
                          <span>No bottle currently open</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Button
                      type="button"
                      variant="soft-primary"
                      size="sm"
                      onClick={() => openSyncShots(rule)}
                      className="whitespace-nowrap shrink-0"
                      title="Create or update sellable POS shot items"
                    >
                      <CurrencyDollarIcon className="w-4 h-4 text-primary" />
                      <span className="text-xs">POS Shots</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleStartEdit(rule)}
                      className="p-2 rounded-xl bg-surface-subtle text-ink-secondary hover:text-primary"
                      title="Edit rule"
                    >
                      <PencilSquareIcon className="w-4 h-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(rule.id, rule.beverageName)}
                      className="p-2 rounded-xl bg-surface-subtle text-danger hover:bg-danger-bg"
                      title="Delete rule"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {syncRule && (
          <form
            onSubmit={handleSyncShotItems}
            className="p-4 rounded-2xl bg-surface-subtle border border-primary/40 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-extrabold text-ink">
                  Generate POS Shot Items: {syncRule.beverageName}
                </h4>
                <p className="text-[11px] text-ink-muted">
                  Select shots to create/sync. Price is optional — leave blank to set it later in Menus.
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setSyncRule(null)}>
                Cancel
              </Button>
            </div>

            <div className="space-y-2">
              {syncShots.map((shot, idx) => (
                <div key={`${shot.name}-${shot.volumeMl}`} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-7">
                    <Checkbox
                      checked={shot.selected}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSyncShots((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, selected: checked } : item))
                        );
                      }}
                      label={`${syncRule.beverageName} - ${shot.name} (${shot.volumeMl}ml)`}
                    />
                  </div>
                  <div className="col-span-5">
                    <Input
                      type="number"
                      min="0"
                      step="any"
                      disabled={!shot.selected}
                      placeholder="Price (optional)"
                      value={shot.price}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSyncShots((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, price: val } : item))
                        );
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <Select
              label="Target Menu Category"
              value={syncCategoryId}
              onChange={(e) => setSyncCategoryId(e.target.value)}
              options={[
                { value: '', label: 'Same as Primary Bottle / Auto "Beverages"' },
                ...beverageCategories.map((c) => ({
                  value: String(c.id || (c as any)._id),
                  label: c.name,
                })),
              ]}
            />

            {Number(branchId) > 0 && (
              <PrintStationsPicker
                branchId={branchId}
                selectedCodes={syncPrintStations}
                onChange={setSyncPrintStations}
              />
            )}

            <Button type="submit" variant="primary" className="w-full" isLoading={isSyncingShots}>
              Create / Sync POS Shot Items
            </Button>
          </form>
        )}
      </div>
      {confirmDialog}
    </Modal>
  );
};
