import React, { useState, useEffect } from "react";
import Modal from "@/atomic/obj.modal";
import { Input } from "@/atomic/atm.input";
import { Select } from "@/atomic/atm.select";
import { Button } from "@/atomic/atm.button";
import type { InventoryItemModel, SupplierModel } from "@/app/models/inventory.model";

export interface InwardStockModalProps {
  isOpen: boolean;
  item: InventoryItemModel | null;
  suppliers: SupplierModel[];
  isPending: boolean;
  onClose: () => void;
  onSubmit: (data: {
    itemId: number;
    quantityReceived: number;
    unitCost: number;
    supplierId?: number;
    batchNumber?: string;
    receivedDate?: string;
    expiryDate?: string;
    notes?: string;
    paymentMethod?: string;
    chequeNo?: string;
    dueDate?: string;
  }) => void;
}

export const InwardStockModal: React.FC<InwardStockModalProps> = ({
  isOpen,
  item,
  suppliers,
  isPending,
  onClose,
  onSubmit,
}) => {
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [supplierId, setSupplierId] = useState<string>("");
  const [batchNumber, setBatchNumber] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [chequeNo, setChequeNo] = useState("");
  const [dueDate, setDueDate] = useState("");

  const todayStr = new Date().toISOString().split("T")[0];

  useEffect(() => {
    if (item) {
      setQuantity("");
      setUnitCost(item.unitCost ? String(item.unitCost) : "0");
      setSupplierId(item.supplierId ? String(item.supplierId) : "");
      setBatchNumber("");
      setReceivedDate(todayStr);
      setExpiryDate("");
      setNotes("");
      setPaymentMethod("CASH");
      setChequeNo("");
      setDueDate("");
    }
  }, [item, isOpen, todayStr]);

  if (!isOpen || !item) return null;

  const uomLabel = item.uomSymbol || "units";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(quantity);
    if (!qtyNum || qtyNum <= 0) return;

    onSubmit({
      itemId: item.id,
      quantityReceived: qtyNum,
      unitCost: Number(unitCost) || 0,
      supplierId: supplierId ? Number(supplierId) : undefined,
      batchNumber: batchNumber.trim() || undefined,
      receivedDate: receivedDate || todayStr,
      expiryDate: expiryDate || undefined,
      notes: notes.trim() || undefined,
      paymentMethod,
      chequeNo: chequeNo.trim() || undefined,
      dueDate: dueDate || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Add Stock Inward: ${item.name}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Info Banner */}
        <div className="p-3 rounded-xl bg-surface-muted border border-theme flex items-center justify-between text-xs">
          <div>
            <span className="text-ink-muted">Current In Stock:</span>
            <span className="ml-1.5 font-bold text-ink">
              {Number(item.currentStock).toFixed(2)} {uomLabel}
            </span>
          </div>
          <div>
            <span className="text-ink-muted">Base Unit:</span>
            <span className="ml-1.5 font-bold text-primary">
              {item.uomName || uomLabel} ({uomLabel})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label={`Inward Quantity (${uomLabel})`}
            type="number"
            step="0.001"
            min="0.001"
            placeholder="e.g. 50"
            value={quantity}
            onChange={(e: any) => setQuantity(e.target.value)}
            required
            autoFocus
          />

          <Input
            label={`Purchase Unit Cost (Rs. per ${uomLabel})`}
            type="number"
            step="0.01"
            min="0"
            placeholder="e.g. 250.00"
            value={unitCost}
            onChange={(e: any) => setUnitCost(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Supplier"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            options={[
              { value: "", label: "None / Direct Purchase" },
              ...suppliers.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />

          <Input
            label="Batch / Lot Number (Optional)"
            placeholder="e.g. LOT-2026-A1"
            value={batchNumber}
            onChange={(e: any) => setBatchNumber(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Input
            label="Received Date"
            type="date"
            value={receivedDate}
            onChange={(e: any) => setReceivedDate(e.target.value)}
          />

          <Input
            label="Expiry Date (Optional)"
            type="date"
            value={expiryDate}
            onChange={(e: any) => setExpiryDate(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Select
            label="Expense Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            options={[
              { value: "CASH", label: "Cash (Paid)" },
              { value: "CARD", label: "Card (Paid)" },
              { value: "BANK_TRANSFER", label: "Bank Transfer (Paid)" },
              { value: "CHEQUE", label: "Cheque (Pending Clearance)" },
              { value: "CREDIT", label: "Supplier Credit (Unpaid Payable)" },
            ]}
          />
          {(paymentMethod === "CHEQUE" || paymentMethod === "CREDIT") && (
            <Input
              label={paymentMethod === "CHEQUE" ? "Cheque Date" : "Credit Due Date"}
              type="date"
              value={dueDate}
              onChange={(e: any) => setDueDate(e.target.value)}
            />
          )}
        </div>

        {paymentMethod === "CHEQUE" && (
          <Input
            label="Cheque Number"
            placeholder="e.g. CHQ-004512"
            value={chequeNo}
            onChange={(e: any) => setChequeNo(e.target.value)}
          />
        )}

        <Input
          label="Notes / Delivery Reference (Optional)"
          placeholder="e.g. Delivered via vendor invoice #9812"
          value={notes}
          onChange={(e: any) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-3 pt-3">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isPending || !Number(quantity)}
            isLoading={isPending}
          >
            {isPending ? "Recording Inward Stock..." : "Record Inward Stock"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
