import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  listModifierGroups,
  createModifierGroup,
  deleteModifierGroup,
  addModifierOption,
  deleteModifierOption,
  type ModifierGroupModel,
} from '@/app/data/http/modifiers/modifiers.api';
import { inventoryItemsQuery } from '@/app/data/http/inventory/inventory-items.query';
import { prepDefinitionsQuery } from '@/app/data/http/inventory/prep-definitions.query';
import { uomsQuery } from '@/app/data/http/inventory/uoms.query';
import { IngredientPicker } from '@/app/components/shared/ingredient-picker.component';
import type {
  InventoryItemModel,
  KitchenPrepDefinitionModel,
  UnitOfMeasureModel,
} from '@/app/models/inventory.model';
import { Button } from '@/atomic/atm.button';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Badge } from '@/atomic/atm.badge';
import { Card } from '@/atomic/atm.card';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { PlusIcon, TrashIcon, SquaresPlusIcon } from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

export interface ModifiersTabProps {
  branchId: string;
}

export const ModifiersTab: React.FC<ModifiersTabProps> = ({ branchId }) => {
  const numericBranchId = Number(branchId) || 0;
  const { confirm, confirmDialog } = useConfirmAction();

  const [groups, setGroups] = useState<ModifierGroupModel[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItemModel[]>([]);
  const [prepDefinitions, setPrepDefinitions] = useState<KitchenPrepDefinitionModel[]>([]);
  const [uoms, setUoms] = useState<UnitOfMeasureModel[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Create group modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectionType, setSelectionType] = useState<'SINGLE' | 'MULTIPLE'>('MULTIPLE');
  const [minSelect, setMinSelect] = useState('0');
  const [maxSelect, setMaxSelect] = useState('');
  const [isSavingGroup, setIsSavingGroup] = useState(false);

  // Add option modal
  const [optionGroupTarget, setOptionGroupTarget] = useState<ModifierGroupModel | null>(null);
  const [optName, setOptName] = useState('');
  const [optPrice, setOptPrice] = useState('0');
  const [optInvId, setOptInvId] = useState('');
  const [optUomId, setOptUomId] = useState('');
  const [optQty, setOptQty] = useState('');
  const [isSavingOpt, setIsSavingOpt] = useState(false);

  const loadData = useCallback(async () => {
    if (!numericBranchId) return;
    setIsLoading(true);
    try {
      const [grpData, invData, prepData, uomData] = await Promise.all([
        listModifierGroups(numericBranchId),
        inventoryItemsQuery({ branchId: numericBranchId }),
        prepDefinitionsQuery({ branchId: numericBranchId }),
        uomsQuery(),
      ]);
      setGroups(grpData);
      setInventoryItems(invData);
      setPrepDefinitions(prepData);
      setUoms(uomData);
    } catch {
      toast.error('Failed to load add-on groups');
    } finally {
      setIsLoading(false);
    }
  }, [numericBranchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      toast.error('Group name is required');
      return;
    }
    setIsSavingGroup(true);
    try {
      await createModifierGroup({
        branch_id: numericBranchId,
        name: groupName.trim(),
        selection_type: selectionType,
        min_select: Number(minSelect) || 0,
        max_select: selectionType === 'SINGLE' ? 1 : maxSelect ? Number(maxSelect) : null,
      });
      toast.success('Add-on group created');
      setGroupModalOpen(false);
      setGroupName('');
      setSelectionType('MULTIPLE');
      setMinSelect('0');
      setMaxSelect('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create group');
    } finally {
      setIsSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (group: ModifierGroupModel) => {
    await confirm({
      title: 'Delete Add-on Group',
      message: `Delete "${group.name}" and its options? Existing past bills will keep their snapshots.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      successMessage: 'Add-on group deleted',
      onConfirm: async () => {
        await deleteModifierGroup(group.id);
        await loadData();
      },
    });
  };

  const handleAddOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionGroupTarget || !optName.trim()) {
      toast.error('Option name is required');
      return;
    }
    if (optInvId && (!optUomId || !optQty || Number(optQty) <= 0)) {
      toast.error('Select a unit and positive quantity for inventory deduction');
      return;
    }
    setIsSavingOpt(true);
    try {
      await addModifierOption(optionGroupTarget.id, {
        name: optName.trim(),
        price_delta: Number(optPrice) || 0,
        inventory_item_id: optInvId ? Number(optInvId) : null,
        uom_id: optInvId ? Number(optUomId) : null,
        quantity: optInvId ? Number(optQty) : null,
      });
      toast.success('Option added');
      setOptionGroupTarget(null);
      setOptName('');
      setOptPrice('0');
      setOptInvId('');
      setOptUomId('');
      setOptQty('');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to add option');
    } finally {
      setIsSavingOpt(false);
    }
  };

  const handleDeleteOption = async (optId: number, optLabel: string) => {
    await confirm({
      title: 'Delete Option',
      message: `Remove "${optLabel}" from this group?`,
      confirmLabel: 'Delete',
      variant: 'danger',
      successMessage: 'Option deleted',
      onConfirm: async () => {
        await deleteModifierOption(optId);
        await loadData();
      },
    });
  };

  const selectedInvItem = useMemo(
    () => inventoryItems.find((i) => String(i.id) === optInvId) ?? null,
    [inventoryItems, optInvId]
  );

  const selectableUoms = useMemo(() => {
    if (!selectedInvItem) return uoms;
    if (selectedInvItem.itemType === 'PREPARED_ITEM') {
      const allowedIds = new Set(
        [selectedInvItem.uomId, selectedInvItem.dispenseUomId]
          .filter((id): id is number => id != null)
          .map(Number)
      );
      if (allowedIds.size > 0) {
        return uoms.filter((u) => allowedIds.has(Number(u.id)));
      }
    }
    return uoms;
  }, [selectedInvItem, uoms]);

  const handleSelectInventoryItem = (invId: string) => {
    setOptInvId(invId);
    const inv = inventoryItems.find((i) => String(i.id) === invId);
    if (!inv) {
      setOptUomId('');
      return;
    }
    setOptUomId(String(inv.dispenseUomId || inv.uomId || ''));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-ink">Add-ons & Extras Groups</h2>
          <p className="text-sm text-ink-muted">
            Create reusable modifier groups (e.g. Kottu Add-ons, Spice Level) with optional inventory deduction, then link them to products.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          rounded="xl"
          onClick={() => setGroupModalOpen(true)}
          className="inline-flex items-center gap-2 shrink-0"
        >
          <PlusIcon className="w-4 h-4" />
          <span>New Group</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="text-sm text-ink-muted py-12 text-center">Loading add-on groups...</div>
      ) : groups.length === 0 ? (
        <Card className="p-10 text-center space-y-3 border border-theme bg-surface">
          <SquaresPlusIcon className="w-10 h-10 text-ink-muted mx-auto" />
          <div className="font-bold text-ink">No add-on groups yet</div>
          <p className="text-sm text-ink-muted max-w-md mx-auto">
            Create a group like &ldquo;Kottu Add-ons&rdquo; with Extra Cheese (+Rs. 250) or Extra Chicken (+Rs. 350) and assign it to any dish.
          </p>
          <Button type="button" variant="primary" size="sm" onClick={() => setGroupModalOpen(true)}>
            Create First Group
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {groups.map((grp) => (
            <Card key={grp.id} className="p-5 border border-theme bg-surface space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-extrabold text-ink text-base">{grp.name}</h3>
                    <Badge variant={grp.selection_type === 'SINGLE' ? 'info' : 'neutral'}>
                      {grp.selection_type === 'SINGLE' ? 'Single choice' : 'Multi choice'}
                    </Badge>
                    {grp.min_select > 0 && <Badge variant="warning">Required ({grp.min_select})</Badge>}
                  </div>
                  <p className="text-xs text-ink-muted mt-1">
                    {grp.options.length} option{grp.options.length === 1 ? '' : 's'} • Linked to {grp.linked_product_ids.length} product{grp.linked_product_ids.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="soft-primary"
                    size="sm"
                    onClick={() => setOptionGroupTarget(grp)}
                    className="inline-flex items-center gap-1"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Option</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteGroup(grp)}
                    className="text-danger hover:bg-danger/10 p-2"
                    title="Delete group"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {grp.options.length === 0 ? (
                <div className="text-xs text-ink-muted italic py-3 border-t border-theme">
                  No options added yet. Click &ldquo;Option&rdquo; to add extras.
                </div>
              ) : (
                <div className="divide-y divide-theme border-t border-theme">
                  {grp.options.map((opt) => (
                    <div key={opt.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <div className="font-semibold text-ink">{opt.name}</div>
                        {opt.inventory_item_name && (
                          <div className="text-xs text-ink-muted">
                            Deducts {opt.quantity} {opt.uom_symbol || ''} of {opt.inventory_item_name}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={opt.price_delta > 0 ? 'success' : 'neutral'}>
                          {opt.price_delta > 0 ? `+Rs. ${opt.price_delta.toFixed(2)}` : 'Free'}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteOption(opt.id, opt.name)}
                          className="text-ink-muted hover:text-danger p-1"
                          title="Delete option"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create Group Modal */}
      <Modal
        isOpen={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title="New Add-on Group"
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <Input
            label="Group Name"
            placeholder="e.g. Kottu Add-ons, Spice Level"
            value={groupName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setGroupName(e.target.value)}
            required
          />
          <Select
            label="Selection Type"
            value={selectionType}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
              setSelectionType(e.target.value as 'SINGLE' | 'MULTIPLE')
            }
            options={[
              { value: 'MULTIPLE', label: 'Multiple choice (e.g. Extra Cheese + Extra Chicken)' },
              { value: 'SINGLE', label: 'Single choice (e.g. Spice Level)' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Min Select"
              type="number"
              min="0"
              value={minSelect}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMinSelect(e.target.value)}
            />
            {selectionType === 'MULTIPLE' && (
              <Input
                label="Max Select (optional)"
                type="number"
                min="1"
                placeholder="Unlimited"
                value={maxSelect}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMaxSelect(e.target.value)}
              />
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setGroupModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingGroup}>
              Create Group
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Option Modal */}
      <Modal
        isOpen={Boolean(optionGroupTarget)}
        onClose={() => setOptionGroupTarget(null)}
        title={`Add Option to "${optionGroupTarget?.name || ''}"`}
      >
        <form onSubmit={handleAddOption} className="space-y-4">
          <Input
            label="Option Name"
            placeholder="e.g. Extra Cheese, Less Spicy"
            value={optName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOptName(e.target.value)}
            required
          />
          <Input
            label="Extra Price (Rs.)"
            type="number"
            min="0"
            step="0.01"
            value={optPrice}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOptPrice(e.target.value)}
          />
          <div className="p-3 rounded-xl border border-theme bg-surface-subtle space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Optional Inventory Deduction
              </span>
              {optInvId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectInventoryItem('')}
                  className="text-xs text-danger h-6 px-2"
                >
                  Clear
                </Button>
              )}
            </div>
            {selectedInvItem ? (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-surface border border-primary/40">
                <div>
                  <div className="text-xs font-bold text-ink">{selectedInvItem.name}</div>
                  <div className="text-[11px] text-ink-muted">
                    {selectedInvItem.itemType === 'PREPARED_ITEM'
                      ? (() => {
                          const p = prepDefinitions.find(
                            (pd) =>
                              Number(pd.outputItemId) === Number(selectedInvItem.id) ||
                              pd.name.trim().toLowerCase() === selectedInvItem.name.trim().toLowerCase()
                          );
                          return p?.baseRawItemName ? `Prepped from ${p.baseRawItemName}` : 'Kitchen Prep';
                        })()
                      : 'Raw Material'}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectInventoryItem('')}
                  className="text-xs text-primary h-7 px-2"
                >
                  Change
                </Button>
              </div>
            ) : (
              <IngredientPicker
                items={inventoryItems}
                preps={prepDefinitions}
                defaultFilter="PREPPED"
                actionLabel="Select"
                onSelect={(it) => handleSelectInventoryItem(String(it.id))}
              />
            )}
            {optInvId && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Qty per Extra"
                  type="number"
                  min="0.001"
                  step="0.001"
                  placeholder="e.g. 50"
                  value={optQty}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOptQty(e.target.value)}
                  required
                />
                <Select
                  label="Unit"
                  value={optUomId}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setOptUomId(e.target.value)}
                  required
                  options={
                    selectableUoms.length === 1
                      ? selectableUoms.map((u) => ({
                          value: String(u.id),
                          label: `${u.symbol} (${u.name})`,
                        }))
                      : [
                          { value: '', label: 'Select unit' },
                          ...selectableUoms.map((u) => ({
                            value: String(u.id),
                            label: `${u.symbol} (${u.name})`,
                          })),
                        ]
                  }
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOptionGroupTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSavingOpt}>
              Add Option
            </Button>
          </div>
        </form>
      </Modal>

      {confirmDialog}
    </div>
  );
};
