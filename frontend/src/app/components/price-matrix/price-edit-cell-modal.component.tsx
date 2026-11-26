import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { PencilSquareIcon } from '@heroicons/react/24/outline';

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
  return (
    <Modal
      isOpen={!!editingCell}
      onClose={onClose}
      title={`Set Price: "${editingCell?.productName}"`}
    >
      {editingCell && (
        <form onSubmit={onSavePrice} className="space-y-4">
          <div className="p-3 bg-slate-50 rounded-xl text-xs space-y-1 border border-slate-200">
            <p className="text-slate-500">
              Menu Column: <strong className="text-slate-900">{editingCell.menuName}</strong>
            </p>
            {basePriceForCell !== undefined && baseMenu?._id !== editingCell.menuId && (
              <p className="text-slate-500">
                Base Menu Reference Price: <strong className="text-primary">LKR {Number(basePriceForCell).toFixed(2)}</strong>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Menu Item Price (LKR)
            </label>
            <Input
              type="number"
              step="0.01"
              min="0"
              required
              placeholder="e.g. 1250.00"
              value={editPriceInput}
              onChange={(e) => setEditPriceInput(e.target.value)}
              className="font-bold text-base"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              type="submit"
              variant="primary"
              disabled={isSaving}
              className="flex-1 py-2.5 text-sm"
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
