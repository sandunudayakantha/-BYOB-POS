import React, { useState, useEffect } from "react";
import { Modal } from "@/atomic/obj.modal";
import { Input } from "@/atomic/atm.input";
import { Select } from "@/atomic/atm.select";
import { Textarea } from "@/atomic/atm.textarea";
import { Checkbox } from "@/atomic/atm.checkbox";
import { Button } from "@/atomic/atm.button";
import type {
  InventoryItemModel,
  KitchenPrepDefinitionModel,
  UnitOfMeasureModel,
} from "@/app/models/inventory.model";

export interface PrepDefinitionModalProps {
  isOpen: boolean;
  baseItem: InventoryItemModel | null;
  rawItems?: InventoryItemModel[];
  editingPrep?: KitchenPrepDefinitionModel | null;
  uoms: UnitOfMeasureModel[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: {
    prepId?: number;
    baseRawItemId: number;
    name: string;
    description?: string;
    uomId?: number;
    portionSizeValue?: number | null;
    portionSizeUomId?: number | null;
    expectedYieldPercent: number;
    requiresImageEvidence: boolean;
    trackWastage: boolean;
    requiresWastageImage: boolean;
  }) => void;
}

export const PrepDefinitionModal: React.FC<PrepDefinitionModalProps> = ({
  isOpen,
  baseItem,
  rawItems = [],
  editingPrep,
  uoms,
  isPending,
  onClose,
  onSubmit,
}) => {
  const [selectedRawItemId, setSelectedRawItemId] = useState<string>("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [expectedYieldPercent, setExpectedYieldPercent] = useState("100");
  const [yieldOutputType, setYieldOutputType] = useState<"MEASURE_UNIT" | "PORTION">("MEASURE_UNIT");
  const [uomId, setUomId] = useState<string>("");
  const [portionSizeValue, setPortionSizeValue] = useState("");
  const [portionSizeUomId, setPortionSizeUomId] = useState<string>("");
  const [requiresImageEvidence, setRequiresImageEvidence] = useState(false);
  const [trackWastage, setTrackWastage] = useState(false);
  const [requiresWastageImage, setRequiresWastageImage] = useState(false);

  const currentRawItem =
    baseItem || rawItems.find((r) => String(r.id) === selectedRawItemId);

  const measureUoms = React.useMemo(() => {
    const list = uoms.filter(
      (u) =>
        u.symbol?.toLowerCase() !== "portion" &&
        u.symbol?.toLowerCase() !== "pcs" &&
        u.uomType !== "PIECE_COUNT"
    );
    return list.length > 0 ? list : uoms;
  }, [uoms]);

  const portionUoms = React.useMemo(() => {
    const list = uoms.filter(
      (u) =>
        u.symbol?.toLowerCase() === "portion" ||
        u.symbol?.toLowerCase() === "pcs" ||
        u.uomType === "PIECE_COUNT"
    );
    return list.length > 0 ? list : uoms;
  }, [uoms]);

  useEffect(() => {
    if (editingPrep) {
      setSelectedRawItemId(String(editingPrep.baseRawItemId));
      setName(editingPrep.name || "");
      setDescription(editingPrep.description || "");
      setExpectedYieldPercent(
        editingPrep.expectedYieldPercent !== undefined
          ? String(editingPrep.expectedYieldPercent)
          : "100"
      );

      const isPortion = Boolean(
        editingPrep.uomSymbol?.toLowerCase() === "portion" ||
        editingPrep.uomSymbol?.toLowerCase() === "pcs"
      );
      setYieldOutputType(isPortion ? "PORTION" : "MEASURE_UNIT");

      if (isPortion) {
        const portionUom = portionUoms.find(
          (u) =>
            u.symbol?.toLowerCase() === "portion" ||
            u.uomType === "PIECE_COUNT"
        );
        setUomId(
          editingPrep.uomId
            ? String(editingPrep.uomId)
            : portionUom
            ? String(portionUom.id)
            : ""
        );
        setPortionSizeValue(
          editingPrep.portionSizeValue !== undefined && editingPrep.portionSizeValue !== null
            ? String(editingPrep.portionSizeValue)
            : ""
        );
        setPortionSizeUomId(
          editingPrep.portionSizeUomId ? String(editingPrep.portionSizeUomId) : ""
        );
      } else {
        setUomId(
          editingPrep.uomId
            ? String(editingPrep.uomId)
            : baseItem?.uomId
            ? String(baseItem.uomId)
            : (measureUoms[0] ? String(measureUoms[0].id) : "")
        );
        setPortionSizeValue("");
        setPortionSizeUomId("");
      }

      setRequiresImageEvidence(Boolean(editingPrep.requiresImageEvidence));
      setTrackWastage(Boolean(editingPrep.trackWastage));
      setRequiresWastageImage(Boolean(editingPrep.requiresWastageImage));
    } else {
      const defaultItemId = baseItem
        ? String(baseItem.id)
        : rawItems[0]
        ? String(rawItems[0].id)
        : "";
      setSelectedRawItemId(defaultItemId);
      setName("");
      setDescription("");
      setExpectedYieldPercent("100");
      setYieldOutputType("MEASURE_UNIT");
      setUomId(
        baseItem?.uomId
          ? String(baseItem.uomId)
          : (measureUoms[0] ? String(measureUoms[0].id) : (uoms[0] ? String(uoms[0].id) : ""))
      );
      setPortionSizeValue("");
      setPortionSizeUomId("");
      setRequiresImageEvidence(false);
      setTrackWastage(false);
      setRequiresWastageImage(false);
    }
  }, [editingPrep, baseItem, rawItems, isOpen, uoms, measureUoms, portionUoms]);

  const handleYieldOutputTypeChange = (type: "MEASURE_UNIT" | "PORTION") => {
    setYieldOutputType(type);
    if (type === "PORTION") {
      const portionUom = portionUoms.find(
        (u) =>
          u.symbol?.toLowerCase() === "portion" ||
          u.uomType === "PIECE_COUNT"
      );
      if (portionUom) {
        setUomId(String(portionUom.id));
      }
      if (!portionSizeUomId) {
        const baseSym = (currentRawItem?.uomSymbol || "").toLowerCase();
        const targetSym = baseSym === "l" || baseSym === "ml" ? "ml" : "g";
        const defUnit = uoms.find((u) => u.symbol?.toLowerCase() === targetSym);
        if (defUnit) {
          setPortionSizeUomId(String(defUnit.id));
        } else if (measureUoms[0]) {
          setPortionSizeUomId(String(measureUoms[0].id));
        }
      }
    } else {
      // Switched to MEASURE_UNIT
      setPortionSizeValue("");
      setPortionSizeUomId("");
      const currentUom = uoms.find((u) => String(u.id) === uomId);
      if (
        !currentUom ||
        currentUom.symbol?.toLowerCase() === "portion" ||
        currentUom.symbol?.toLowerCase() === "pcs" ||
        currentUom.uomType === "PIECE_COUNT"
      ) {
        if (currentRawItem?.uomId) {
          setUomId(String(currentRawItem.uomId));
        } else if (measureUoms[0]) {
          setUomId(String(measureUoms[0].id));
        }
      }
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawId = baseItem ? baseItem.id : Number(selectedRawItemId);
    if (!rawId || !name.trim()) return;

    const isPortion = yieldOutputType === "PORTION";
    const portionUom = uoms.find(
      (u) =>
        u.symbol?.toLowerCase() === "portion" ||
        u.name?.toLowerCase() === "portion" ||
        u.uomType === "PIECE_COUNT"
    );
    const finalUomId = isPortion
      ? (portionUom ? portionUom.id : (uomId ? Number(uomId) : undefined))
      : (uomId ? Number(uomId) : undefined);

    onSubmit({
      prepId: editingPrep?.id,
      baseRawItemId: rawId,
      name: name.trim(),
      description: description.trim() || undefined,
      uomId: finalUomId,
      portionSizeValue: isPortion && portionSizeValue ? Number(portionSizeValue) : null,
      portionSizeUomId: isPortion && portionSizeUomId ? Number(portionSizeUomId) : null,
      expectedYieldPercent: Number(expectedYieldPercent) || 100,
      requiresImageEvidence,
      trackWastage,
      requiresWastageImage: trackWastage ? requiresWastageImage : false,
    });
  };

  const title = editingPrep
    ? `Edit Kitchen Prep: ${editingPrep.name}`
    : currentRawItem
    ? `Define Kitchen Prep for ${currentRawItem.name}`
    : "Define New Kitchen Prep";

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Base Raw Material */}
        {baseItem ? (
          <div className="p-3 rounded-xl bg-surface-muted border border-theme flex items-center justify-between text-xs">
            <div>
              <span className="text-ink-muted">Base Raw Ingredient:</span>
              <span className="ml-1.5 font-bold text-ink">
                {baseItem.name}
              </span>
            </div>
            <div className="text-ink-muted">
              Unit: <strong className="text-primary">{baseItem.uomSymbol}</strong>
            </div>
          </div>
        ) : (
          <Select
            label="Base Raw Material Ingredient"
            value={selectedRawItemId}
            onChange={(e) => setSelectedRawItemId(e.target.value)}
            options={rawItems.map((r) => ({
              value: r.id,
              label: `${r.name} (${r.uomSymbol || "unit"})`,
            }))}
            required
          />
        )}

        <Input
          label="Kitchen Prep Specification Name"
          placeholder="e.g. Trimmed Chicken Breast, Wagyu Burger Patty 150g"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus
        />

        <Textarea
          label="Preparation / Trimming Instructions (Optional)"
          placeholder="e.g. Debone whole raw chicken, separate wings and thighs, trim fat from breast fillets."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />

        {/* Output Yield Type Selector */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
            Prep Output Yield Type
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleYieldOutputTypeChange("MEASURE_UNIT")}
              className={`p-3 rounded-2xl border text-left transition flex items-start justify-start gap-3 cursor-pointer whitespace-normal font-normal ${
                yieldOutputType === "MEASURE_UNIT"
                  ? "border-primary bg-primary-light/60 text-ink ring-2 ring-primary/20"
                  : "border-theme bg-surface-muted text-ink-secondary hover:border-primary-border"
              }`}
            >
              <div
                className={`p-2 rounded-xl text-base shrink-0 ${
                  yieldOutputType === "MEASURE_UNIT"
                    ? "bg-primary text-primary-contrast"
                    : "bg-surface-subtle text-ink-secondary"
                }`}
              >
                ⚖️
              </div>
              <div>
                <span className="font-bold text-xs block text-ink">Measurement Unit</span>
                <span className="text-[11px] text-ink-muted block mt-0.5 leading-snug">
                  Yield measured by weight or volume in kg, g, L, ml (e.g. Deboned Chicken, Broth)
                </span>
              </div>
            </Button>

            <Button
              type="button"
              variant="ghost"
              onClick={() => handleYieldOutputTypeChange("PORTION")}
              className={`p-3 rounded-2xl border text-left transition flex items-start justify-start gap-3 cursor-pointer whitespace-normal font-normal ${
                yieldOutputType === "PORTION"
                  ? "border-primary bg-primary-light/60 text-ink ring-2 ring-primary/20"
                  : "border-theme bg-surface-muted text-ink-secondary hover:border-primary-border"
              }`}
            >
              <div
                className={`p-2 rounded-xl text-base shrink-0 ${
                  yieldOutputType === "PORTION"
                    ? "bg-primary text-primary-contrast"
                    : "bg-surface-subtle text-ink-secondary"
                }`}
              >
                🍔
              </div>
              <div>
                <span className="font-bold text-xs block text-ink">Counted Portions</span>
                <span className="text-[11px] text-ink-muted block mt-0.5 leading-snug">
                  Yield counted as discrete portions / pieces (e.g. Patties, Dough balls, Cutlets)
                </span>
              </div>
            </Button>
          </div>
        </div>

        {/* Expected Yield and Output UOM */}
        {yieldOutputType === "MEASURE_UNIT" ? (
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Expected Yield (%)"
              type="number"
              step="0.1"
              min="1"
              max="500"
              placeholder="100"
              value={expectedYieldPercent}
              onChange={(e) => setExpectedYieldPercent(e.target.value)}
              required
            />

            <Select
              label="Output Tracking Unit (UOM)"
              value={uomId}
              onChange={(e) => setUomId(e.target.value)}
              options={measureUoms.map((u) => ({
                value: u.id,
                label: `${u.name} (${u.symbol})`,
              }))}
              required
            />
          </div>
        ) : (
          <div>
            <Input
              label="Expected Yield (%)"
              type="number"
              step="0.1"
              min="1"
              max="500"
              placeholder="100"
              value={expectedYieldPercent}
              onChange={(e) => setExpectedYieldPercent(e.target.value)}
              required
            />
          </div>
        )}

        {/* If Portion selected, show Portion Specs */}
        {yieldOutputType === "PORTION" && (
          <div className="p-3.5 rounded-2xl bg-primary-light/60 border border-primary-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-primary">
                Standard Portion Specification
              </span>
              <span className="text-[10px] text-primary/80 font-semibold">
                Batch logging will record output as count of portions
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Portion Weight / Size"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="e.g. 100"
                value={portionSizeValue}
                onChange={(e) => setPortionSizeValue(e.target.value)}
                required
              />

              <Select
                label="Portion Weight Unit"
                value={portionSizeUomId}
                onChange={(e) => setPortionSizeUomId(e.target.value)}
                options={measureUoms.map((u) => ({
                  value: u.id,
                  label: `${u.name} (${u.symbol})`,
                }))}
                required
              />
            </div>
          </div>
        )}

        {/* Governance Checkboxes */}
        <div className="space-y-2 pt-2 border-t border-theme">
          <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
            Kitchen Evidence & Wastage Governance
          </label>

          <Checkbox
            id="prep-requires-image"
            checked={requiresImageEvidence}
            onChange={(e) => setRequiresImageEvidence(e.target.checked)}
            label="Require chef photo evidence of prepared yield when logging batches"
          />

          <Checkbox
            id="prep-track-wastage"
            checked={trackWastage}
            onChange={(e) => setTrackWastage(e.target.checked)}
            label="Track trimming loss and wastage logs for this prep recipe"
          />

          {trackWastage && (
            <div className="ml-5">
              <Checkbox
                id="prep-requires-wastage-image"
                checked={requiresWastageImage}
                onChange={(e) => setRequiresWastageImage(e.target.checked)}
                label="Require photo evidence for trimmed wastage"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-3">
          <Button
            type="button"
            variant="secondary"
            rounded="full"
            onClick={onClose}
            className="px-4 py-2.5 font-bold text-xs shadow-none cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            rounded="full"
            disabled={isPending || !name.trim()}
            isLoading={isPending}
            className="px-5 py-2.5 font-bold text-xs shadow-none cursor-pointer"
          >
            {isPending
              ? "Saving Kitchen Prep..."
              : editingPrep
              ? "Save Changes"
              : "Create Kitchen Prep"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
