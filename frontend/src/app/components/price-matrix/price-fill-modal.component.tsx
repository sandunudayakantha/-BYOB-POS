import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Button } from '@/atomic/atm.button';
import { Checkbox } from '@/atomic/atm.checkbox';
import { SparklesIcon } from '@heroicons/react/24/outline';

export interface PriceFillModalProps {
  isOpen?: boolean;
  menu?: any;
  fillModalMenu?: any;
  onClose: () => void;
  menus?: any[];
  fillPercentage: string;
  setFillPercentage: (val: string) => void;
  fillOverwrite: boolean;
  setFillOverwrite: (val: boolean) => void;
  onSubmit?: (e: React.FormEvent) => void;
  onFillSubmit?: (e: React.FormEvent) => void;
  isSubmitting?: boolean;
  isPending?: boolean;
  onSelectMenu?: (menu: any) => void;
}

export const PriceFillModal: React.FC<PriceFillModalProps> = ({
  isOpen,
  menu,
  fillModalMenu,
  onClose,
  menus = [],
  fillPercentage,
  setFillPercentage,
  fillOverwrite,
  setFillOverwrite,
  onSubmit,
  onFillSubmit,
  isSubmitting,
  isPending,
  onSelectMenu,
}) => {
  const activeMenu = fillModalMenu ?? menu;
  const open = isOpen ?? Boolean(activeMenu);
  const handleSubmit = onFillSubmit ?? onSubmit;
  const loading = Boolean(isPending ?? isSubmitting);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={`Auto-Fill / Sync Products into "${activeMenu?.name || ''}"`}
    >
      {activeMenu && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {menus.length > 0 && onSelectMenu && (
            <Select
              label="Select Target Menu to Populate"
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

          <p className="text-xs text-slate-500 leading-relaxed">
            Instantly populate missing catalog products from the <strong>Base Menu</strong> into <strong>"{activeMenu.name}"</strong> with an optional percentage markup.
          </p>

          <Input
            label="Percentage Markup on Base Price (%)"
            type="number"
            step="0.1"
            placeholder="e.g. 15 for +15% markup, 0 for same base price"
            value={fillPercentage}
            onChange={(e: any) => setFillPercentage(e.target.value)}
            required
          />

          <div className="pt-2 border-t border-theme">
            <Checkbox
              checked={fillOverwrite}
              onChange={(e) => setFillOverwrite(e.target.checked)}
              label="Overwrite existing product prices in this menu"
              description="Leave unchecked to fill missing products only while preserving existing item prices."
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-primary-light border border-primary-border text-xs space-y-1">
            <span className="font-bold text-primary block">Auto-Fill Calculation Preview:</span>
            <p className="text-ink-secondary">
              Base Menu Item Price: <span className="font-bold text-ink">1,000.00 LKR</span>
            </p>
            <p className="text-ink-secondary">
              Markup Applied: <span className="font-bold text-primary">+{fillPercentage}%</span>
            </p>
            <p className="text-ink-secondary">
              New Target Menu Item Price: <span className="font-black text-primary">{(1000 * (1 + Number(fillPercentage || 0) / 100)).toFixed(2)} LKR</span>
            </p>
          </div>

          <Button
            type="submit"
            variant="primary"
            rounded="full"
            disabled={loading}
            isLoading={loading}
            className="w-full py-3 font-bold text-sm shadow-none flex items-center justify-center gap-2"
          >
            <SparklesIcon className="w-4 h-4 stroke-[2.5]" />
            <span>{loading ? 'Populating Menu Products...' : `Populate "${activeMenu.name}" (+${fillPercentage}%)`}</span>
          </Button>
        </form>
      )}
    </Modal>
  );
};
