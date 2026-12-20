import React from 'react';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Button } from '@/atomic/atm.button';
import { PhotoIcon } from '@heroicons/react/24/outline';
import type { BranchModel } from '@/app/models/branch.model';

export interface BranchFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingBranch: BranchModel | null;
  formData: {
    name: string;
    address: string;
    phone: string;
    logo: string;
    coverImage: string;
    isMain: boolean;
    serviceChargePercent: string | number;
  };
  setFormData: React.Dispatch<React.SetStateAction<any>>;
  logoFile: File | null;
  setLogoFile: (file: File | null) => void;
  logoPreview: string;
  setLogoPreview: (url: string) => void;
  coverFile: File | null;
  setCoverFile: (file: File | null) => void;
  coverPreview: string;
  setCoverPreview: (url: string) => void;
  handleLogoChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleCoverChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  errors?: Record<string, string>;
  setErrors?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export const BranchFormModal: React.FC<BranchFormModalProps> = ({
  isOpen,
  onClose,
  editingBranch,
  formData,
  setFormData,
  logoPreview,
  coverPreview,
  handleLogoChange,
  handleCoverChange,
  errors = {},
  setErrors,
  onSubmit,
  isSubmitting,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingBranch ? 'Edit Branch & Branding' : 'Create Branch'}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input
          label="Branch Name"
          placeholder="e.g. Colombo Central Outlet"
          value={formData.name}
          error={errors.name}
          onChange={(e: any) => {
            setFormData({ ...formData, name: e.target.value });
            if (setErrors && errors.name) {
              setErrors((prev) => ({ ...prev, name: '' }));
            }
          }}
          required
        />
        <Input
          label="Address"
          placeholder="e.g. 123 Galle Road, Colombo 03"
          value={formData.address}
          error={errors.address}
          onChange={(e: any) => {
            setFormData({ ...formData, address: e.target.value });
            if (setErrors && errors.address) {
              setErrors((prev) => ({ ...prev, address: '' }));
            }
          }}
          required
        />
        <Input
          label="Phone Number"
          placeholder="e.g. +94 11 234 5678"
          value={formData.phone}
          error={errors.phone}
          onChange={(e: any) => {
            setFormData({ ...formData, phone: e.target.value });
            if (setErrors && errors.phone) {
              setErrors((prev) => ({ ...prev, phone: '' }));
            }
          }}
          required
        />

        <Input
          label="Service Charge (%)"
          type="number"
          min={0}
          max={100}
          step="0.5"
          placeholder="e.g. 10"
          value={String(formData.serviceChargePercent ?? '0')}
          error={errors.service_charge_percent}
          onChange={(e: any) => {
            setFormData({ ...formData, serviceChargePercent: e.target.value });
            if (setErrors && errors.service_charge_percent) {
              setErrors((prev) => ({ ...prev, service_charge_percent: '' }));
            }
          }}
        />

        {/* Logo upload */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-secondary mb-2">
            Branch / Brand Logo (Circular)
          </label>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-surface-subtle border border-theme overflow-hidden flex items-center justify-center">
              {logoPreview ? (
                <img src={logoPreview} alt="Logo" className="w-full h-full object-cover" />
              ) : (
                <PhotoIcon className="w-6 h-6 text-ink-muted" />
              )}
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-subtle hover:bg-surface-hover text-ink border border-theme text-xs font-semibold cursor-pointer transition">
              <PhotoIcon className="w-4 h-4 text-primary" />
              <span>{logoPreview ? 'Change Logo' : 'Upload Logo'}</span>
              <Input
                type="file"
                accept="image/*"
                onChange={handleLogoChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Cover banner upload */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-ink-secondary mb-2">
            Header Banner Image (Wide Landscape)
          </label>
          <div className="flex flex-col gap-2">
            <div className="w-full h-24 rounded-2xl bg-surface-subtle border border-theme overflow-hidden flex items-center justify-center">
              {coverPreview ? (
                <img src={coverPreview} alt="Cover" className="w-full h-full object-cover" />
              ) : (
                <PhotoIcon className="w-8 h-8 text-ink-muted" />
              )}
            </div>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-surface-subtle hover:bg-surface-hover text-ink border border-theme text-xs font-semibold cursor-pointer transition w-fit">
              <PhotoIcon className="w-4 h-4 text-primary" />
              <span>{coverPreview ? 'Change Banner Image' : 'Upload Banner Image'}</span>
              <Input
                type="file"
                accept="image/*"
                onChange={handleCoverChange}
                className="hidden"
              />
            </label>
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
          {editingBranch ? 'Save Branch Changes' : 'Create Branch'}
        </Button>
      </form>
    </Modal>
  );
};
