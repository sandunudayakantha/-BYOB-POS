import React, { useState } from "react";
import { Modal } from "@/atomic/obj.modal";
import { useBranch } from "@/contexts/BranchContext";
import { PrintStationsPicker } from "@/app/components/products/print-stations-picker.component";
import { Input } from "@/atomic/atm.input";
import { Select } from "@/atomic/atm.select";
import { Button } from "@/atomic/atm.button";
import { Checkbox } from "@/atomic/atm.checkbox";
import { Badge } from "@/atomic/atm.badge";
import type { UnitOfMeasureModel, SupplierModel, ItemType } from "@/app/models/inventory.model";
import type { CategoryModel } from "@/app/models/product.model";
import {
  SparklesIcon,
  InformationCircleIcon,
  BuildingStorefrontIcon,
  CakeIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";

export interface CreateRawItemModalProps {
  isOpen: boolean;
  uoms: UnitOfMeasureModel[];
  suppliers: SupplierModel[];
  categories?: CategoryModel[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    sku?: string;
    supplierId?: number;
    uomId: number;
    itemType: ItemType;
    currentStock: number;
    reorderThreshold: number;
    unitCost: number;
    isActive: boolean;
    canMakePreps?: boolean;
    packSize?: number;
    dispenseUomId?: number;
    autoCreateMenuProduct?: boolean;
    requiresRecipe?: boolean;
    printStations?: string[];
    sellingPrice?: number;
    categoryId?: number;
    recordAsExpense?: boolean;
    paymentMethod?: string;
    chequeNo?: string;
    dueDate?: string;
  }) => void;
}

export const CreateRawItemModal: React.FC<CreateRawItemModalProps> = ({
  isOpen,
  uoms,
  suppliers,
  categories = [],
  isPending,
  onClose,
  onSubmit,
}) => {
  const [step, setStep] = useState<number>(1);
  const [stepError, setStepError] = useState<string>("");
  const [classificationMode, setClassificationMode] = useState<"RAW_MATERIAL" | "BEVERAGE_RETAIL">("RAW_MATERIAL");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [supplierId, setSupplierId] = useState<string>("");
  const [uomId, setUomId] = useState<string>("");
  const [currentStock, setCurrentStock] = useState<string>("0");
  const [unitCost, setUnitCost] = useState<string>("0");
  const [reorderThreshold, setReorderThreshold] = useState<string>("0");
  const [isActive, setIsActive] = useState<boolean>(true);
  const [canMakePreps, setCanMakePreps] = useState<boolean>(true);

  // Dual-unit Bar Beverage states
  const [packSize, setPackSize] = useState<string>("1000");
  const [dispenseUomId, setDispenseUomId] = useState<string>("");
  const [enableDualUnit, setEnableDualUnit] = useState<boolean>(false);

  // Direct Resale / Beverage POS auto-catalog states
  const { activeBranch } = useBranch();
  const activeBranchId = Number(activeBranch?._id || activeBranch?.id || 0);
  const [autoCreateMenuProduct, setAutoCreateMenuProduct] = useState<boolean>(true);
  const [requiresRecipe, setRequiresRecipe] = useState<boolean>(false);
  const [printStations, setPrintStations] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string>("");

  // Optional initial stock expense recording
  const [recordAsExpense, setRecordAsExpense] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<string>("CASH");
  const [chequeNo, setChequeNo] = useState<string>("");
  const [dueDate, setDueDate] = useState<string>("");

  const stepLabels =
    classificationMode === "RAW_MATERIAL"
      ? ["Type", "Details & Stock", "Kitchen & Review"]
      : ["Type", "Pouring Setup", "Stock & Supplier", "POS & Review"];
  const totalSteps = stepLabels.length;

  // Auto-select sensible defaults when uoms load
  React.useEffect(() => {
    if (uoms.length === 0) return;

    if (!uomId) {
      const bottleUom = uoms.find(
        (u) => u.name.toLowerCase().includes("bottle") || u.symbol.toLowerCase() === "btl"
      );
      const firstUom = bottleUom || uoms[0];
      setUomId(String(firstUom.id));
    }

    if (!dispenseUomId) {
      const mlUom = uoms.find((u) => u.symbol.toLowerCase() === "ml");
      if (mlUom) {
        setDispenseUomId(String(mlUom.id));
      } else if (uoms.length > 1) {
        setDispenseUomId(String(uoms[1].id));
      }
    }
  }, [uoms, uomId, dispenseUomId]);

  const beverageCategories = React.useMemo(
    () => categories.filter((c) => c.categoryType !== "FOOD"),
    [categories]
  );

  // Default to first dedicated beverage category if one exists
  React.useEffect(() => {
    if (beverageCategories.length > 0 && !categoryId) {
      const bevCat = beverageCategories.find((c) => c.categoryType === "BEVERAGE");
      setCategoryId(bevCat ? String(bevCat.id || (bevCat as any)._id || "") : "");
    }
  }, [beverageCategories, categoryId]);

  const resetForm = React.useCallback(() => {
    setStep(1);
    setStepError("");
    setClassificationMode("RAW_MATERIAL");
    setName("");
    setSku("");
    setSupplierId("");
    const bottleUom = uoms.find(
      (u) => u.name.toLowerCase().includes("bottle") || u.symbol.toLowerCase() === "btl"
    );
    setUomId(uoms.length > 0 ? String((bottleUom || uoms[0]).id) : "");
    setCurrentStock("0");
    setUnitCost("0");
    setReorderThreshold("0");
    setIsActive(true);
    setCanMakePreps(true);
    setEnableDualUnit(false);
    setPackSize("1000");
    setAutoCreateMenuProduct(true);
    setCategoryId("");
  }, [uoms]);

  // Reset wizard to Step 1 every time the modal opens
  React.useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen, resetForm]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const effectiveItemType: ItemType =
    classificationMode === "RAW_MATERIAL"
      ? "RAW_MATERIAL"
      : enableDualUnit
      ? "BAR_BEVERAGE"
      : "DIRECT_RESALE";

  const validateCurrentStep = (): boolean => {
    setStepError("");
    if (step === 2) {
      if (!name.trim()) {
        setStepError("Please enter an item name before continuing.");
        return false;
      }
      if (!uomId) {
        setStepError("Please select a tracking/storage unit.");
        return false;
      }
      if (classificationMode === "BEVERAGE_RETAIL" && enableDualUnit) {
        if (!packSize || Number(packSize) <= 0) {
          setStepError("Please enter a valid bottle/container capacity greater than 0.");
          return false;
        }
        if (!dispenseUomId) {
          setStepError("Please select a dispense/pour unit.");
          return false;
        }
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => Math.min(totalSteps, prev + 1));
  };

  const handleBack = () => {
    setStepError("");
    setStep((prev) => Math.max(1, prev - 1));
  };

  const submitFinalForm = () => {
    if (!validateCurrentStep()) return;

    onSubmit({
      name: name.trim(),
      sku: sku.trim() || undefined,
      supplierId: supplierId ? Number(supplierId) : undefined,
      uomId: Number(uomId),
      itemType: effectiveItemType,
      currentStock: Number(currentStock) || 0,
      reorderThreshold: Number(reorderThreshold) || 0,
      unitCost: Number(unitCost) || 0,
      isActive,
      canMakePreps,
      packSize:
        classificationMode === "BEVERAGE_RETAIL" && enableDualUnit
          ? Number(packSize) || undefined
          : undefined,
      dispenseUomId:
        classificationMode === "BEVERAGE_RETAIL" && enableDualUnit && dispenseUomId
          ? Number(dispenseUomId)
          : undefined,
      autoCreateMenuProduct:
        classificationMode === "BEVERAGE_RETAIL" ? autoCreateMenuProduct : undefined,
      requiresRecipe:
        classificationMode === "BEVERAGE_RETAIL" && autoCreateMenuProduct
          ? requiresRecipe
          : undefined,
      printStations:
        classificationMode === "BEVERAGE_RETAIL" && autoCreateMenuProduct
          ? printStations
          : undefined,
      categoryId:
        classificationMode === "BEVERAGE_RETAIL" && autoCreateMenuProduct && categoryId
          ? Number(categoryId)
          : undefined,
      recordAsExpense:
        (Number(currentStock) || 0) > 0 && (Number(unitCost) || 0) > 0 ? recordAsExpense : false,
      paymentMethod: recordAsExpense ? paymentMethod : undefined,
      chequeNo: recordAsExpense && paymentMethod === "CHEQUE" ? chequeNo.trim() || undefined : undefined,
      dueDate:
        recordAsExpense && (paymentMethod === "CHEQUE" || paymentMethod === "CREDIT")
          ? dueDate || undefined
          : undefined,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < totalSteps) {
      handleNext();
      return;
    }
    submitFinalForm();
  };

  if (!isOpen) return null;

  const selectedUom = uoms.find((u) => String(u.id) === uomId);
  const uomSymbol = selectedUom?.symbol || "units";
  const selectedDispenseUom = uoms.find((u) => String(u.id) === dispenseUomId);
  const dispenseSymbol = selectedDispenseUom?.symbol || "ml";
  const selectedSupplier = suppliers.find((s) => String(s.id) === supplierId);
  const selectedCategory = beverageCategories.find(
    (c) => String(c.id || (c as any)._id) === categoryId
  );

  const progressPercent = Math.round((step / totalSteps) * 100);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        step === 1
          ? "Add Inventory Item"
          : classificationMode === "RAW_MATERIAL"
          ? "Add Kitchen Raw Material"
          : enableDualUnit
          ? "Add Bar Beverage / Pourable Liquid"
          : "Add Retail & Bar Beverage"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Progress Stepper Header */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-ink">
              Step {step} of {totalSteps}: {stepLabels[step - 1]}
            </span>
            <span className="text-ink-muted font-semibold">{progressPercent}%</span>
          </div>
          <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}>
            {stepLabels.map((label, idx) => {
              const stepNum = idx + 1;
              const isCompleted = step > stepNum;
              const isCurrent = step === stepNum;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-1.5 text-[11px] font-semibold truncate ${
                    isCurrent
                      ? "text-primary"
                      : isCompleted
                      ? "text-ink"
                      : "text-ink-muted"
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      isCurrent
                        ? "bg-primary text-primary-contrast"
                        : isCompleted
                        ? "bg-primary-light text-primary border border-primary-border"
                        : "bg-surface-muted text-ink-muted border border-theme"
                    }`}
                  >
                    {isCompleted ? <CheckIcon className="w-2.5 h-2.5 stroke-[3]" /> : stepNum}
                  </span>
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Error Banner */}
        {stepError && (
          <div className="p-3 rounded-xl bg-danger-bg border border-danger-border text-danger text-xs font-semibold">
            {stepError}
          </div>
        )}

        {/* STEP 1: Choose Item Type */}
        {step === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-ink-muted">
              Select what kind of inventory item you are adding. The remaining steps will adapt automatically.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setClassificationMode("RAW_MATERIAL");
                  setCanMakePreps(true);
                  setStepError("");
                }}
                className={`h-auto p-4 rounded-2xl border text-left flex flex-col items-start gap-2 whitespace-normal ${
                  classificationMode === "RAW_MATERIAL"
                    ? "bg-primary-light/60 border-primary text-ink shadow-sm"
                    : "bg-surface-muted border-theme text-ink-secondary hover:text-ink"
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-surface border border-theme flex items-center justify-center text-primary">
                  <CakeIcon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-sm text-ink">Kitchen Raw Material</div>
                  <p className="text-xs font-normal text-ink-muted leading-relaxed">
                    Cooking ingredients, meats, spices, and base items used in kitchen dishes and preps.
                  </p>
                </div>
              </Button>

              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setClassificationMode("BEVERAGE_RETAIL");
                  setCanMakePreps(false);
                  setStepError("");
                }}
                className={`h-auto p-4 rounded-2xl border text-left flex flex-col items-start gap-2 whitespace-normal ${
                  classificationMode === "BEVERAGE_RETAIL"
                    ? "bg-primary-light/60 border-primary text-ink shadow-sm"
                    : "bg-surface-muted border-theme text-ink-secondary hover:text-ink"
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-surface border border-theme flex items-center justify-center text-primary">
                  <BuildingStorefrontIcon className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-sm text-ink">Retail &amp; Bar Beverage</div>
                  <p className="text-xs font-normal text-ink-muted leading-relaxed">
                    Bottles, cans, spirits &amp; mixers. Supports whole-unit sales, ml pouring, or both.
                  </p>
                </div>
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2 (RAW_MATERIAL): Details & Stock */}
        {step === 2 && classificationMode === "RAW_MATERIAL" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label="Raw Item Name"
                  placeholder="e.g. Whole Raw Chicken, Wagyu Beef"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <Input
                label="SKU / Barcode"
                placeholder="e.g. CHK-01"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Tracking Unit (UOM)"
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label={`Initial Stock (${uomSymbol})`}
                type="number"
                step="0.001"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
              />
              <Input
                label={`Cost / ${uomSymbol} (Rs.)`}
                type="number"
                step="0.01"
                min="0"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
              <Input
                label={`Reorder Alert (${uomSymbol})`}
                type="number"
                step="0.01"
                min="0"
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
              />
            </div>

            {(Number(currentStock) || 0) > 0 && (Number(unitCost) || 0) > 0 && (
              <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme space-y-3">
                <Checkbox
                  id="create-record-initial-expense"
                  checked={recordAsExpense}
                  onChange={(e) => setRecordAsExpense(e.target.checked)}
                  label="Record initial stock as a Finance Expense"
                  description="Leave unchecked if this is existing opening stock; check if purchased today."
                />
                {recordAsExpense && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Select
                      label="Payment Method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      options={[
                        { value: "CASH", label: "Cash (Paid)" },
                        { value: "CARD", label: "Card (Paid)" },
                        { value: "BANK_TRANSFER", label: "Bank Transfer (Paid)" },
                        { value: "CHEQUE", label: "Cheque (Pending)" },
                        { value: "CREDIT", label: "Supplier Credit (Unpaid)" },
                      ]}
                    />
                    {(paymentMethod === "CHEQUE" || paymentMethod === "CREDIT") && (
                      <Input
                        label={paymentMethod === "CHEQUE" ? "Cheque Date" : "Credit Due Date"}
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    )}
                    {paymentMethod === "CHEQUE" && (
                      <div className="col-span-2">
                        <Input
                          label="Cheque Number"
                          placeholder="e.g. CHQ-004512"
                          value={chequeNo}
                          onChange={(e) => setChequeNo(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 3 (RAW_MATERIAL): Kitchen Usage & Review */}
        {step === 3 && classificationMode === "RAW_MATERIAL" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme">
              <Checkbox
                id="create-can-make-preps"
                checked={canMakePreps}
                onChange={(e) => setCanMakePreps(e.target.checked)}
                label="Can make Kitchen Preps"
                description="Allow kitchen staff to use this item as a base ingredient to prepare sub-recipes (e.g. patties, deboned meats, sauces)."
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme">
              <Checkbox
                id="create-is-active-raw"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                label="Item is active for stock inwarding & kitchen recipes"
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-primary-light/40 border border-primary-border space-y-2 text-xs">
              <div className="font-bold text-ink">Summary</div>
              <div className="grid grid-cols-2 gap-2 text-ink-secondary">
                <span>Item Name:</span>
                <span className="font-bold text-ink text-right">{name}</span>
                <span>Classification:</span>
                <span className="font-bold text-ink text-right">Kitchen Raw Material</span>
                <span>Opening Stock:</span>
                <span className="font-bold text-ink text-right">
                  {currentStock || "0"} {uomSymbol}
                </span>
                <span>Cost / {uomSymbol}:</span>
                <span className="font-bold text-ink text-right">Rs. {unitCost || "0"}</span>
                <span>Supplier:</span>
                <span className="font-bold text-ink text-right">
                  {selectedSupplier?.name || "None / Direct Purchase"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2 (BEVERAGE_RETAIL): Beverage & Pouring Setup */}
        {step === 2 && classificationMode === "BEVERAGE_RETAIL" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <Input
                  label="Beverage / Product Name"
                  placeholder={
                    enableDualUnit
                      ? "e.g. Coca-Cola 1L, Rum 750ml"
                      : "e.g. Coca-Cola 330ml Can, Water Bottle 500ml"
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <Input
                label="SKU / Barcode"
                placeholder="e.g. COKE-1L"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-primary-light/60 border border-primary-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-primary">
                  <SparklesIcon className="w-4 h-4 text-primary shrink-0" />
                  <span>Bar Pour &amp; Mixology Tracking (Bottle/Can ⇄ ml)</span>
                </div>
                <Checkbox
                  checked={enableDualUnit}
                  onChange={(e) => setEnableDualUnit(e.target.checked)}
                  label="Enable ml Pouring"
                />
              </div>

              {enableDualUnit ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Select
                      label="Storage Unit"
                      value={uomId}
                      onChange={(e) => setUomId(e.target.value)}
                      options={uoms.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))}
                      required
                    />
                    <Input
                      label={`Capacity / ${uomSymbol}`}
                      type="number"
                      step="1"
                      min="1"
                      value={packSize}
                      onChange={(e) => setPackSize(e.target.value)}
                      placeholder="1000"
                      required
                    />
                    <Select
                      label="Pour Unit"
                      value={dispenseUomId}
                      onChange={(e) => setDispenseUomId(e.target.value)}
                      options={uoms.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))}
                      required
                    />
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-primary bg-surface/80 p-2.5 rounded-xl border border-primary-border">
                    <InformationCircleIcon className="w-4 h-4 shrink-0 text-primary mt-0.5" />
                    <span>
                      <strong>Smart Liquid Depletion:</strong> 1 {uomSymbol} contains{" "}
                      <strong>
                        {packSize || "1000"} {dispenseSymbol}
                      </strong>
                      . Pouring 100 {dispenseSymbol} in a cocktail deducts{" "}
                      <strong>
                        {(100 / (Number(packSize) || 1000) || 0).toFixed(3)} {uomSymbol}
                      </strong>
                      .
                    </span>
                  </div>
                </>
              ) : (
                <Select
                  label="Tracking Unit (UOM)"
                  value={uomId}
                  onChange={(e) => setUomId(e.target.value)}
                  options={uoms.map((u) => ({ value: u.id, label: `${u.name} (${u.symbol})` }))}
                  required
                />
              )}
            </div>
          </div>
        )}

        {/* STEP 3 (BEVERAGE_RETAIL): Stock & Supplier */}
        {step === 3 && classificationMode === "BEVERAGE_RETAIL" && (
          <div className="space-y-4">
            <Select
              label="Primary Supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              options={[
                { value: "", label: "None / Direct Purchase" },
                ...suppliers.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label={`Initial Stock (${uomSymbol})`}
                type="number"
                step="0.001"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
              />
              <Input
                label={`Cost / ${uomSymbol} (Rs.)`}
                type="number"
                step="0.01"
                min="0"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
              <Input
                label={`Reorder Alert (${uomSymbol})`}
                type="number"
                step="0.01"
                min="0"
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
              />
            </div>

            {(Number(currentStock) || 0) > 0 && (Number(unitCost) || 0) > 0 && (
              <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme space-y-3">
                <Checkbox
                  id="create-record-initial-expense"
                  checked={recordAsExpense}
                  onChange={(e) => setRecordAsExpense(e.target.checked)}
                  label="Record initial stock as a Finance Expense"
                  description="Leave unchecked if this is existing opening stock; check if purchased today."
                />
                {recordAsExpense && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Select
                      label="Payment Method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      options={[
                        { value: "CASH", label: "Cash (Paid)" },
                        { value: "CARD", label: "Card (Paid)" },
                        { value: "BANK_TRANSFER", label: "Bank Transfer (Paid)" },
                        { value: "CHEQUE", label: "Cheque (Pending)" },
                        { value: "CREDIT", label: "Supplier Credit (Unpaid)" },
                      ]}
                    />
                    {(paymentMethod === "CHEQUE" || paymentMethod === "CREDIT") && (
                      <Input
                        label={paymentMethod === "CHEQUE" ? "Cheque Date" : "Credit Due Date"}
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                      />
                    )}
                    {paymentMethod === "CHEQUE" && (
                      <div className="col-span-2">
                        <Input
                          label="Cheque Number"
                          placeholder="e.g. CHQ-004512"
                          value={chequeNo}
                          onChange={(e) => setChequeNo(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 4 (BEVERAGE_RETAIL): POS Sale & Review */}
        {step === 4 && classificationMode === "BEVERAGE_RETAIL" && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-primary-light/60 border border-primary-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-ink">
                  <BuildingStorefrontIcon className="w-4 h-4 text-primary" />
                  <span>POS Menu Catalog Integration</span>
                </div>
                <Checkbox
                  checked={autoCreateMenuProduct}
                  onChange={(e) => setAutoCreateMenuProduct(e.target.checked)}
                  label="Publish to Menu Catalog"
                />
              </div>

              {autoCreateMenuProduct && (
                <div className="pt-1 space-y-3">
                  <Select
                    label="Menu Category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    options={[
                      { value: "", label: 'Auto-create "Beverages" Category' },
                      ...beverageCategories.map((c) => ({
                        value: c.id || (c as any)._id,
                        label: c.name,
                      })),
                    ]}
                  />
                  <div className="p-2.5 rounded-xl bg-surface border border-theme space-y-1">
                    <Checkbox
                      id="inv-requires-recipe"
                      checked={requiresRecipe}
                      onChange={(e) => setRequiresRecipe(e.target.checked)}
                      label="Allow Mixology Recipe (Mixed Drink / Cocktail)"
                    />
                    <p className="text-[11px] text-ink-muted pl-6">
                      Keep OFF for direct-sale items like Gal Arrack, Coca-Cola, or bottled water.
                    </p>
                  </div>
                  {activeBranchId > 0 && (
                    <PrintStationsPicker
                      branchId={activeBranchId}
                      selectedCodes={printStations}
                      onChange={setPrintStations}
                    />
                  )}
                </div>
              )}

              <p className="text-[11px] text-ink-muted">
                {autoCreateMenuProduct
                  ? "Appears on POS & QR Menu for direct sale AND stays available in Beverage Recipes."
                  : "Stored in Inventory only — hidden from POS direct sales, available in Beverage Recipes."}
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme">
              <Checkbox
                id="create-is-active-bev"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                label={
                  enableDualUnit
                    ? "Item is active for stock inwarding & bar dispensing"
                    : "Item is active for stock inwarding & direct menu sales"
                }
              />
            </div>

            <div className="p-3.5 rounded-2xl bg-surface-muted border border-theme space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink">Summary</span>
                <Badge variant={autoCreateMenuProduct ? "primary" : "info"} size="sm">
                  {autoCreateMenuProduct ? "POS + Beverage Recipes" : "Inventory + Beverage Recipes"}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-ink-secondary">
                <span>Name:</span>
                <span className="font-bold text-ink text-right">{name}</span>
                <span>Mode:</span>
                <span className="font-bold text-ink text-right">
                  {enableDualUnit
                    ? `Bar Pouring (1 ${uomSymbol} = ${packSize} ${dispenseSymbol})`
                    : `Whole Unit (${uomSymbol})`}
                </span>
                <span>Opening Stock:</span>
                <span className="font-bold text-ink text-right">
                  {currentStock || "0"} {uomSymbol}
                </span>
                {autoCreateMenuProduct && (
                  <>
                    <span>Menu Category:</span>
                    <span className="font-bold text-ink text-right">
                      {selectedCategory?.name || "Beverages"}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="flex items-center justify-between gap-3 pt-3 border-t border-theme">
          {step === 1 ? (
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={handleClose}
            >
              Cancel
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={handleBack}
            >
              <ArrowLeftIcon className="w-4 h-4" />
              <span>Back</span>
            </Button>
          )}

          {step < totalSteps ? (
            <Button
              key="wizard-next-btn"
              type="button"
              variant="primary"
              rounded="full"
              onClick={handleNext}
            >
              <span>Next</span>
              <ArrowRightIcon className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              key="wizard-submit-btn"
              type="button"
              variant="primary"
              rounded="full"
              disabled={isPending}
              isLoading={isPending}
              onClick={submitFinalForm}
            >
              {isPending
                ? "Saving..."
                : classificationMode === "RAW_MATERIAL"
                ? "Add Raw Material"
                : enableDualUnit
                ? "Add Bar Beverage"
                : "Add Beverage Item"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
};
