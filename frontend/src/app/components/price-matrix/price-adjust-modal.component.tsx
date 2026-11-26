import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Select } from '@/atomic/atm.select';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { CalculatorIcon } from '@heroicons/react/24/outline';

export interface PriceAdjustModalProps {
  isOpen?: boolean;
  menu?: any;
  adjustModalMenu?: any;
  onClose: () => void;
  menus?: any[];
  adjustPercentage: string;
  setAdjustPercentage: (val: string) => void;
  adjustSourceMode: 'BASE_MENU' | 'CURRENT_MENU';
  setAdjustSourceMode: (val: 'BASE_MENU' | 'CURRENT_MENU') => void;
  onSubmit?: (e: React.FormEvent) => void;
  onAdjustSubmit?: (e: React.FormEvent) => void;
  isSubmitting?: boolean;
  isPending?: boolean;
  onSelectMenu?: (menu: any) => void;
}

export const PriceAdjustModal: React.FC<PriceAdjustModalProps> = ({
  isOpen,
  menu,
  adjustModalMenu,
  onClose,
  menus = [],
  adjustPercentage,
  setAdjustPercentage,
  adjustSourceMode,
  setAdjustSourceMode,
  onSubmit,
  onAdjustSubmit,
  isSubmitting,
  isPending,
  onSelectMenu,
}) => {
  const activeMenu = adjustModalMenu ?? menu;
  const open = isOpen ?? Boolean(activeMenu);
  const handleSubmit = onAdjustSubmit ?? onSubmit;
  const loading = Boolean(isPending ?? isSubmitting);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={`Percentage Price Adjustment: "${activeMenu?.name || ''}"`}
    >
      {activeMenu && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {menus.length > 0 && onSelectMenu && (
            <Select
              label="Target Menu for Adjustment"
              value={activeMenu?._id || activeMenu?.id}
              onChange={(e) => {
                const selected = menus.find((m) => String(m._id || m.id) === String(e.target.value));
                if (selected) onSelectMenu(selected);
              }}
              options={menus.map((m) => ({
                value: m._id || m.id,
                label: `${m.name} ${m.isBaseMenu ? '(Base Menu ★)' : ''}`,
              }))}
              required
            />
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Adjustment Percentage (%)
            </label>
            <Input
              type="number"
              step="0.1"
              placeholder="e.g. 15 for +15%, -10 for -10%"
              value={adjustPercentage}
              onChange={(e) => setAdjustPercentage(e.target.value)}
              className="font-bold"
              required
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-theme">
            <label className="block text-xs font-bold text-ink-secondary uppercase tracking-wider">
              Calculation Baseline Source
            </label>

            <div className="space-y-2 bg-surface-muted p-3.5 rounded-2xl border border-theme">
              <label className="flex items-center gap-3 text-xs font-semibold text-ink-secondary cursor-pointer">
                <Input
                  type="radio"
                  name="sourceModeMatrix"
                  value="BASE_MENU"
                  checked={adjustSourceMode === 'BASE_MENU'}
                  onChange={() => setAdjustSourceMode('BASE_MENU')}
                  className="w-4 h-4 p-0 accent-primary"
                />
                <span>Calculate relative to <strong>Base Menu</strong> prices (Recommended)</span>
              </label>

              <label className="flex items-center gap-3 text-xs font-semibold text-ink-secondary cursor-pointer">
                <Input
                  type="radio"
                  name="sourceModeMatrix"
                  value="CURRENT_MENU"
                  checked={adjustSourceMode === 'CURRENT_MENU'}
                  onChange={() => setAdjustSourceMode('CURRENT_MENU')}
                  className="w-4 h-4 p-0 accent-primary"
                />
                <span>Calculate relative to <strong>Current Menu</strong> prices</span>
              </label>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-primary-light border border-primary-border text-xs space-y-1">
            <span className="font-bold text-primary block">Sample Price Math Preview:</span>
            <p className="text-ink-secondary">
              Baseline Item Price: <span className="font-bold text-ink">100.00 LKR</span>
            </p>
            <p className="text-ink-secondary">
              Adjustment: <span className="font-bold text-primary">{Number(adjustPercentage) >= 0 ? `+${adjustPercentage}` : adjustPercentage}%</span>
            </p>
            <p className="text-ink-secondary">
              New Calculated Price: <span className="font-black text-primary">{(100 * (1 + Number(adjustPercentage || 0) / 100)).toFixed(2)} LKR</span>
            </p>
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            isLoading={loading}
            className="w-full py-2.5 font-bold text-sm"
          >
            <CalculatorIcon className="w-4 h-4" />
            <span>{loading ? 'Calculating & Updating Prices...' : `Apply ${Number(adjustPercentage) >= 0 ? '+' : ''}${adjustPercentage}% Price Change`}</span>
          </Button>
        </form>
      )}
    </Modal>
  );
};
