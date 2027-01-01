import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Textarea } from '@/atomic/atm.textarea';
import { Button } from '@/atomic/atm.button';
import { Checkbox } from '@/atomic/atm.checkbox';
import type { MenuModel } from '@/app/models/menu.model';

export interface MenuFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingMenu: MenuModel | null;
  formData: {
    name: string;
    description: string;
    status: 'ACTIVE' | 'INACTIVE';
    isBaseMenu: boolean;
    applyServiceCharge: boolean;
  };
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const MenuFormModal: React.FC<MenuFormModalProps> = ({
  isOpen,
  onClose,
  editingMenu,
  formData,
  setFormData,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingMenu ? 'Edit Menu' : 'Create Menu Variant'}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Menu Name"
          placeholder="e.g. Dine-In Standard, UberEats Peak, Happy Hour"
          value={formData.name}
          onChange={(e: any) => setFormData({ ...formData, name: e.target.value })}
          required
        />
        <Textarea
          label="Description"
          placeholder="Optional notes or operational schedule for this menu..."
          value={formData.description}
          onChange={(e: any) => setFormData({ ...formData, description: e.target.value })}
        />
        <Select
          label="Status"
          value={formData.status}
          onChange={(e: any) => setFormData({ ...formData, status: e.target.value })}
          options={[
            { value: 'ACTIVE', label: 'Active' },
            { value: 'INACTIVE', label: 'Inactive' },
          ]}
        />
        <div className="space-y-3 pt-2">
          <Checkbox
            checked={formData.isBaseMenu}
            onChange={(e) => setFormData({ ...formData, isBaseMenu: e.target.checked })}
            label="Set as Default Base Menu for this Branch"
          />
          <div>
            <Checkbox
              checked={formData.applyServiceCharge}
              onChange={(e) =>
                setFormData({ ...formData, applyServiceCharge: e.target.checked })
              }
              label="Apply Service Charge to bills from this menu"
            />
            <p className="ml-6 mt-0.5 text-xs text-ink-muted">
              Uncheck for Take-Away, Pickup, or Delivery menus that should not add a service charge.
            </p>
          </div>
        </div>
        <Button
          type="submit"
          variant="primary"
          rounded="full"
          disabled={isSubmitting}
          isLoading={isSubmitting}
          className="w-full font-bold shadow-none"
        >
          {editingMenu ? 'Save Changes' : 'Create Menu'}
        </Button>
      </form>
    </Modal>
  );
};
