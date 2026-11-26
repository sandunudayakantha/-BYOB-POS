import React, { useState } from "react";
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from "@/atomic/atm.button";
import type { KitchenPrepDefinitionModel } from "@/app/models/inventory.model";

interface LogPrepBatchModalProps {
  isOpen: boolean;
  prep: KitchenPrepDefinitionModel | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: {
    prepDefinitionId: number;
    rawInputQuantity: number;
    actualYieldQuantity: number;
    wastageQuantity?: number;
    wastageReason?: string;
    prepImageUrl?: string;
    wastageImageUrl?: string;
  }) => void;
}

export const LogPrepBatchModal: React.FC<LogPrepBatchModalProps> = ({
  isOpen,
  prep,
  isPending,
  onClose,
  onSubmit,
}) => {
  const [rawInputQuantity, setRawInputQuantity] = useState("");
  const [actualYieldQuantity, setActualYieldQuantity] = useState("");
  const [wastageQuantity, setWastageQuantity] = useState("");
  const [wastageReason, setWastageReason] = useState("");
  const [prepImageUrl, setPrepImageUrl] = useState("");
  const [wastageImageUrl, setWastageImageUrl] = useState("");

  React.useEffect(() => {
    if (prep) {
      setRawInputQuantity("");
      setActualYieldQuantity("");
      setWastageQuantity("");
      setWastageReason("");
      setPrepImageUrl("");
      setWastageImageUrl("");
    }
  }, [prep]);

  if (!isOpen || !prep) return null;

  const isPortion = Boolean(
    prep.uomSymbol?.toLowerCase() === "portion" ||
    prep.uomSymbol?.toLowerCase() === "pcs"
  );

  const calcExpectedPortions = () => {
    const rawNum = parseFloat(rawInputQuantity) || 0;
    const yieldTarget = (Number(prep.expectedYieldPercent) || 100) / 100;
    const portionVal = Number(prep.portionSizeValue) || 1;
    const pSym = (prep.portionSizeUomSymbol || "").toLowerCase();
    const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
    let factor = 1;
    if ((rawSym === "kg" && pSym === "g") || (rawSym === "l" && pSym === "ml")) factor = 0.001;
    else if ((rawSym === "g" && pSym === "kg") || (rawSym === "ml" && pSym === "l")) factor = 1000;
    const portionInRawUom = portionVal * factor;
    if (portionInRawUom <= 0) return 0;
    return Math.round((rawNum * yieldTarget) / portionInRawUom);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Log Preparation Batch: ${prep.name}`}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            prepDefinitionId: prep.id,
            rawInputQuantity: Number(rawInputQuantity),
            actualYieldQuantity: Number(actualYieldQuantity),
            wastageQuantity: wastageQuantity ? Number(wastageQuantity) : undefined,
            wastageReason: wastageReason || undefined,
            prepImageUrl: prepImageUrl || undefined,
            wastageImageUrl: wastageImageUrl || undefined,
          });
        }}
        className="space-y-4"
      >
        {isPortion && (
          <div className="p-3 rounded-xl bg-primary-light/60 border border-primary-border text-xs text-primary flex items-center justify-between">
            <div>
              <span className="font-bold block">Portion Sized Item</span>
              <span>
                Standard portion:{" "}
                <strong>
                  {Number(prep.portionSizeValue || 1)} {prep.portionSizeUomSymbol || "g"}
                </strong>{" "}
                per portion
              </span>
            </div>
            {parseFloat(rawInputQuantity) > 0 && (
              <div className="text-right">
                <span className="text-[10px] text-primary/80 block uppercase font-bold">
                  Expected Portions
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const expected = calcExpectedPortions();
                    if (expected > 0) {
                      setActualYieldQuantity(String(expected));
                      const portionVal = Number(prep.portionSizeValue) || 1;
                      const pSym = (prep.portionSizeUomSymbol || "").toLowerCase();
                      const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
                      let factor = 1;
                      if ((rawSym === "kg" && pSym === "g") || (rawSym === "l" && pSym === "ml")) factor = 0.001;
                      else if ((rawSym === "g" && pSym === "kg") || (rawSym === "ml" && pSym === "l")) factor = 1000;
                      const portionInRawUom = portionVal * factor;
                      const rawNum = parseFloat(rawInputQuantity) || 0;
                      const consumed = expected * portionInRawUom;
                      const waste = rawNum > consumed ? (rawNum - consumed).toFixed(2) : "0.00";
                      setWastageQuantity(waste);
                    }
                  }}
                  className="p-0 h-auto font-extrabold text-sm text-primary hover:underline hover:bg-transparent"
                  title="Click to auto-fill expected portions"
                >
                  ~{calcExpectedPortions()} portions
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Input
            label={`Raw Input Qty Taken (${
              prep.baseRawItemUomSymbol
                ? `${prep.baseRawItemName} in ${prep.baseRawItemUomSymbol}`
                : prep.baseRawItemName || ""
            })`}
            type="number"
            step="0.01"
            placeholder="e.g. 10.00"
            value={rawInputQuantity}
            onChange={(e) => {
              const rawVal = e.target.value;
              const rawNum = parseFloat(rawVal) || 0;
              const yieldNum = parseFloat(actualYieldQuantity) || 0;

              let calculatedWastage: string;
              if (isPortion && prep.portionSizeValue) {
                const portionVal = Number(prep.portionSizeValue) || 0;
                const pSym = (prep.portionSizeUomSymbol || "").toLowerCase();
                const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
                let factor = 1;
                if ((rawSym === "kg" && pSym === "g") || (rawSym === "l" && pSym === "ml")) factor = 0.001;
                else if ((rawSym === "g" && pSym === "kg") || (rawSym === "ml" && pSym === "l")) factor = 1000;
                const portionInRawUom = portionVal * factor;
                const consumedRaw = yieldNum * portionInRawUom;
                calculatedWastage = rawNum > consumedRaw ? (rawNum - consumedRaw).toFixed(2) : "0.00";
              } else {
                const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
                const prepSym = (prep.uomSymbol || "").toLowerCase();
                let factor = 1;
                if ((rawSym === "kg" && prepSym === "g") || (rawSym === "l" && prepSym === "ml")) factor = 0.001;
                else if ((rawSym === "g" && prepSym === "kg") || (rawSym === "ml" && prepSym === "l")) factor = 1000;
                const yieldInRawUom = yieldNum * factor;
                calculatedWastage = rawNum > yieldInRawUom ? (rawNum - yieldInRawUom).toFixed(2) : "0.00";
              }

              setRawInputQuantity(rawVal);
              if (yieldNum > 0) setWastageQuantity(calculatedWastage);
            }}
            required
          />
          <Input
            label={
              isPortion
                ? "Actual Yield Produced (portions)"
                : `Actual Yield Produced (${prep.uomSymbol || prep.baseRawItemUomSymbol || "unit"})`
            }
            type="number"
            step={isPortion ? "1" : "0.01"}
            placeholder={isPortion ? (calcExpectedPortions() > 0 ? `e.g. ${calcExpectedPortions()}` : "e.g. 85") : "e.g. 8.50"}
            value={actualYieldQuantity}
            onChange={(e) => {
              const yieldVal = e.target.value;
              const rawNum = parseFloat(rawInputQuantity) || 0;
              const yieldNum = parseFloat(yieldVal) || 0;

              let calculatedWastage: string;
              if (isPortion && prep.portionSizeValue) {
                const portionVal = Number(prep.portionSizeValue) || 0;
                const pSym = (prep.portionSizeUomSymbol || "").toLowerCase();
                const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
                let factor = 1;
                if ((rawSym === "kg" && pSym === "g") || (rawSym === "l" && pSym === "ml")) factor = 0.001;
                else if ((rawSym === "g" && pSym === "kg") || (rawSym === "ml" && pSym === "l")) factor = 1000;
                const portionInRawUom = portionVal * factor;
                const consumedRaw = yieldNum * portionInRawUom;
                calculatedWastage = rawNum > consumedRaw ? (rawNum - consumedRaw).toFixed(2) : "0.00";
              } else {
                const rawSym = (prep.baseRawItemUomSymbol || "").toLowerCase();
                const prepSym = (prep.uomSymbol || "").toLowerCase();
                let factor = 1;
                if ((rawSym === "kg" && prepSym === "g") || (rawSym === "l" && prepSym === "ml")) factor = 0.001;
                else if ((rawSym === "g" && prepSym === "kg") || (rawSym === "ml" && prepSym === "l")) factor = 1000;
                const yieldInRawUom = yieldNum * factor;
                calculatedWastage = rawNum > yieldInRawUom ? (rawNum - yieldInRawUom).toFixed(2) : "0.00";
              }

              setActualYieldQuantity(yieldVal);
              if (rawNum > 0) setWastageQuantity(calculatedWastage);
            }}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label={
              prep.trackWastage
                ? `Wastage / Trimmings Quantity in ${prep.baseRawItemUomSymbol || "units"} (Required)`
                : `Wastage / Trimmings Quantity in ${prep.baseRawItemUomSymbol || "units"} (Optional)`
            }
            type="number"
            step="0.01"
            placeholder="e.g. 1.50"
            value={wastageQuantity}
            onChange={(e) => setWastageQuantity(e.target.value)}
            required={Boolean(prep.trackWastage)}
          />
          <Input
            label="Reason / Trimming Note"
            placeholder="e.g. Bones & skin removed"
            value={wastageReason}
            onChange={(e) => setWastageReason(e.target.value)}
          />
        </div>

        {prep.requiresWastageImage && (
          <Input
            label="Wastage Photo URL (Required Proof)"
            placeholder="https://... or image storage URL"
            value={wastageImageUrl}
            onChange={(e) => setWastageImageUrl(e.target.value)}
            required
          />
        )}

        {prep.requiresImageEvidence && (
          <Input
            label="Prep Batch Image Evidence URL (Mandatory)"
            placeholder="https://... or uploaded image URL"
            value={prepImageUrl}
            onChange={(e) => setPrepImageUrl(e.target.value)}
            required
          />
        )}

        <Button
          type="submit"
          variant="primary"
          rounded="full"
          disabled={isPending}
          isLoading={isPending}
          className="w-full py-3 font-bold text-sm shadow-none"
        >
          {isPending ? "Processing Batch..." : "Confirm Batch & Update Stock"}
        </Button>
      </form>
    </Modal>
  );
};
