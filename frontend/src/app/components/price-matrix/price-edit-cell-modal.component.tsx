import React, { useEffect, useState } from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { PencilSquareIcon } from '@heroicons/react/24/outline';

const QUICK_PERCENT_PRESETS = [5, 10, 15, 20, 25, 50];

interface PriceEditCellModalProps {
  editingCell: any;
  onClose: () => void;
  editPriceInput: string;
  setEditPriceInput: (val: string) => void;
  basePriceForCell?: number;
  baseMenu?: any;
  onSavePrice: (e: React.FormEvent) => void;
  onRemoveItem: (menuItemId: string) => void;
  isSaving: boolean;
  isRemoving: boolean;
}

export const PriceEditCellModal: React.FC<PriceEditCellModalProps> = ({
  editingCell,
  onClose,
  editPriceInput,
  setEditPriceInput,
  basePriceForCell,
  baseMenu,
  onSavePrice,
  onRemoveItem,
  isSaving,
  isRemoving,
}) => {
  const [percentInput, setPercentInput] = useState('');

  const numericBase =
    basePriceForCell !== undefined && !isNaN(Number(basePriceForCell))
      ? Number(basePriceForCell)
      : NaN;
  const hasBaseRef =
    !!editingCell &&
    baseMenu?._id !== editingCell.menuId &&
    !isNaN(numericBase) &&
    numericBase > 0;

  useEffect(() => {
    if (!editingCell || !hasBaseRef) {
      setPercentInput('');
      return;
    }
    const currentPrice = Number(editPriceInput);
    if (editPriceInput !== '' && !isNaN(currentPrice) && currentPrice >= 0) {
      const pct = ((currentPrice - numericBase) / numericBase) * 100;
      setPercentInput(Number.isInteger(pct) ? String(pct) : pct.toFixed(1));
    } else {
      setPercentInput('');
    }
    // Sync initial % only when opening/switching the editing cell
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingCell?.productId, editingCell?.menuId, hasBaseRef, numericBase]);

  const applyPercentage = (pct: number) => {
    if (!hasBaseRef || isNaN(pct)) return;
    const computed = Math.max(0, numericBase * (1 + pct / 100));
    setEditPriceInput(computed.toFixed(2));
    setPercentInput(String(pct));
  };

  const handlePercentChange = (val: string) => {
    setPercentInput(val);
    if (val === '' || val === '-' || !hasBaseRef) return;
    const pct = Number(val);
    if (!isNaN(pct)) {
      const computed = Math.max(0, numericBase * (1 + pct / 100));
      setEditPriceInput(computed.toFixed(2));
    }
  };

  const handlePriceChange = (val: string) => {
    setEditPriceInput(val);
    if (!hasBaseRef) return;
    if (val === '') {
      setPercentInput('');
      return;
    }
    const price = Number(val);
    if (!isNaN(price) && price >= 0) {
      const pct = ((price - numericBase) / numericBase) * 100;
      setPercentInput(Number.isInteger(pct) ? String(pct) : pct.toFixed(1));
    }
  };

  return (
    <Modal
      isOpen={!!editingCell}
      onClose={onClose}
      title={`Set Price: "${editingCell?.productName}"`}
    >
      {editingCell && (
        <form onSubmit={onSavePrice} className="space-y-4">
          <div className="p-3 bg-surface-muted rounded-xl text-xs space-y-1 border border-theme">
            <p className="text-ink-muted">
              Menu Column: <strong className="text-ink">{editingCell.menuName}</strong>
            </p>
            {basePriceForCell !== undefined && baseMenu?._id !== editingCell.menuId && (
              <p className="text-ink-muted">
                Base Menu Reference Price:{' '}
                <strong className="text-primary">LKR {Number(basePriceForCell).toFixed(2)}</strong>
              </p>
            )}
          </div>

          {hasBaseRef && (
            <div className="space-y-2.5 p-3 rounded-xl bg-surface-subtle border border-theme">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold text-ink-secondary uppercase tracking-wider">
                  Quick Adjust from Base (%)
                </label>
                <div className="w-28">
                  <Input
                    type="number"
                    step="0.5"
                    placeholder="e.g. +15"
                    value={percentInput}
                    onChange={(e) => handlePercentChange(e.target.value)}
                    aria-label="Percentage adjustment from base price"
                    className="py-1.5 px-2.5 text-sm font-bold text-right"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PERCENT_PRESETS.map((pct) => {
                  const isActive = percentInput !== '' && Number(percentInput) === pct;
                  return (
                    <Button
                      key={pct}
                      type="button"
                      size="sm"
                      rounded="lg"
                      variant={isActive ? 'primary' : 'outline'}
                      onClick={() => applyPercentage(pct)}
                      className="px-2.5 py-1 text-xs font-bold"
                    >
                      {pct > 0 ? `+${pct}%` : `${pct}%`}
                    </Button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-ink-secondary uppercase tracking-wider mb-1">
              Menu Item Price (LKR)
            </label>
            <Input
              type="number"
              step="0.01"
              min="0"
              required
              placeholder="e.g. 1250.00"
              value={editPriceInput}
              onChange={(e) => handlePriceChange(e.target.value)}
              className="font-bold text-base"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              type="submit"
              variant="primary"
              disabled={isSaving}
              className="flex-1"
              icon={PencilSquareIcon}
            >
              {isSaving ? 'Saving...' : editingCell.menuItemId ? 'Update Price' : 'Add to Menu'}
            </Button>

            {editingCell.menuItemId && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => onRemoveItem(editingCell.menuItemId)}
                disabled={isRemoving}
                className="px-4 py-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-xs"
              >
                Remove
              </Button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
};
