import React, { useState } from "react";
import Modal from "@/atomic/obj.modal";
import { Input } from "@/atomic/atm.input";
import { Select } from "@/atomic/atm.select";
import { Checkbox } from "@/atomic/atm.checkbox";
import { Button } from "@/atomic/atm.button";
import type { InventoryItemModel, UnitOfMeasureModel, SupplierModel } from "@/app/models/inventory.model";

interface EditRawItemModalProps {
  isOpen: boolean;
  item: InventoryItemModel | null;
  uoms: UnitOfMeasureModel[];
  suppliers: SupplierModel[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: {
    itemId: number;
    name: string;
    sku?: string;
    supplierId?: number;
    uomId: number;
    reorderThreshold: number;
    isActive: boolean;
    canMakePreps?: boolean;
    packSize?: number;
    dispenseUomId?: number;
  }) => void;
}

export const EditRawItemModal: React.FC<EditRawItemModalProps> = ({
  isOpen,
  item,
  uoms,
  suppliers,
  isPending,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(item?.name || "");
  const [sku, setSku] = useState(item?.sku || "");
  const [supplierId, setSupplierId] = useState<string>(item?.supplierId ? String(item.supplierId) : "");
  const [uomId, setUomId] = useState<string>(item?.uomId ? String(item.uomId) : "");
  const [reorderThreshold, setReorderThreshold] = useState<string>(
    item?.reorderThreshold !== undefined ? String(item.reorderThreshold) : "0"
  );
  const [isActive, setIsActive] = useState<boolean>(item?.isActive ?? true);
  const [canMakePreps, setCanMakePreps] = useState<boolean>(item?.canMakePreps ?? true);
  const [packSize, setPackSize] = useState<string>(item?.packSize ? String(item.packSize) : "1000");
  const [dispenseUomId, setDispenseUomId] = useState<string>(item?.dispenseUomId ? String(item.dispenseUomId) : "");
  const [enableDualUnit, setEnableDualUnit] = useState<boolean>(Boolean(item?.packSize && Number(item?.packSize) > 0));

  React.useEffect(() => {
    if (item) {
      setName(item.name || "");
      setSku(item.sku || "");
      setSupplierId(item.supplierId ? String(item.supplierId) : "");
      setUomId(item.uomId ? String(item.uomId) : "");
      setReorderThreshold(item.reorderThreshold !== undefined ? String(item.reorderThreshold) : "0");
      setIsActive(item.isActive ?? true);
      setCanMakePreps(item.canMakePreps ?? true);
      setPackSize(item.packSize ? String(item.packSize) : "1000");
      setDispenseUomId(item.dispenseUomId ? String(item.dispenseUomId) : "");
      setEnableDualUnit(Boolean(item.packSize && Number(item.packSize) > 0));
    }
  }, [item]);

  if (!isOpen || !item) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Edit Item: ${item.name}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            itemId: item.id,
            name,
            sku,
            supplierId: supplierId ? Number(supplierId) : undefined,
            uomId: Number(uomId),
            reorderThreshold: Number(reorderThreshold),
            isActive,
            canMakePreps,
            packSize:
              item.itemType === "BAR_BEVERAGE" || (item.itemType === "DIRECT_RESALE" && enableDualUnit)
                ? Number(packSize) || undefined
                : undefined,
            dispenseUomId:
              (item.itemType === "BAR_BEVERAGE" || (item.itemType === "DIRECT_RESALE" && enableDualUnit)) && dispenseUomId
                ? Number(dispenseUomId)
                : undefined,
          });
        }}
        className="space-y-4"
      >
        <Input
          label="Raw Item Name"
          placeholder="e.g. Whole Raw Chicken"
          value={name}
          onChange={(e: any) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Base Tracking Unit (UOM)"
            value={uomId}
            onChange={(e) => setUomId(e.target.value)}
            options={uoms.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))}
            required
          />

          <Select
            label="Primary Supplier"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            options={[
              { value: "", label: "None / Direct Purchase" },
              ...suppliers.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="SKU / Barcode"
            placeholder="e.g. CHK-RAW-001"
            value={sku}
            onChange={(e: any) => setSku(e.target.value)}
          />

          <Input
            label={`Reorder Alert Threshold (${item.uomSymbol || "units"})`}
            type="number"
            step="0.01"
            value={reorderThreshold}
            onChange={(e: any) => setReorderThreshold(e.target.value)}
            required
          />
        </div>

        {(item.itemType === "BAR_BEVERAGE" || item.itemType === "DIRECT_RESALE") && (
          <div className="p-3.5 rounded-2xl bg-primary-light/60 border border-primary-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-primary block">
                {item.itemType === "BAR_BEVERAGE"
                  ? "Dual-Unit Dispensing Configuration"
                  : "Bar Pour & Mocktail Tracking (Dual-Unit: Bottle/Can ⇄ ml)"}
              </span>
              {item.itemType === "DIRECT_RESALE" && (
                <Checkbox
                  id="edit-enable-dual-unit"
                  checked={enableDualUnit}
                  onChange={(e) => setEnableDualUnit(e.target.checked)}
                  label="Enable ml Pouring"
                />
              )}
            </div>
            {(item.itemType === "BAR_BEVERAGE" || enableDualUnit) && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <Input
                  label={`Capacity per ${item.uomSymbol || "Bottle"}`}
                  type="number"
                  step="1"
                  min="1"
                  value={packSize}
                  onChange={(e: any) => setPackSize(e.target.value)}
                  placeholder="1000"
                  required
                />
                <Select
                  label="Dispense / Pour Unit"
                  value={dispenseUomId}
                  onChange={(e) => setDispenseUomId(e.target.value)}
                  options={uoms.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))}
                  required
                />
              </div>
            )}
          </div>
        )}

        <div className="p-3 rounded-2xl bg-surface-muted border border-theme">
          <Checkbox
            id="edit-can-make-preps"
            checked={canMakePreps}
            onChange={(e) => setCanMakePreps(e.target.checked)}
            label="Can make Kitchen Preps"
            description="Allow kitchen staff to use this item as a base ingredient to prepare sub-recipes (e.g. patties, deboned meats, sauces)."
          />
        </div>

        <div className="pt-1">
          <Checkbox
            id="edit-is-active"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            label="Item is Active for Kitchen Preps & Catalog Recipes"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          disabled={isPending}
          isLoading={isPending}
          className="w-full py-2.5 font-bold text-sm"
        >
          {isPending ? "Saving Changes..." : "Save Item Changes"}
        </Button>
      </form>
    </Modal>
  );
};
