import React, { useCallback, useEffect, useState } from 'react';
import {
  createOtpApproverConfig,
  deleteOtpApproverConfig,
  listOtpApproverConfigs,
  updateOtpApproverConfig,
  type OtpApproverConfigModel,
  type RoleEligibleApproverModel,
} from '@/app/data/http/pos/otp-approvers.api';
import type { StaffUserModel } from '@/app/models/pos.model';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import {
  PlusIcon,
  TrashIcon,
  PhoneIcon,
  UserIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';
import toast from 'react-hot-toast';

export interface OtpApproversTabProps {
  branchId: number;
  branchName: string;
  users: StaffUserModel[];
}

export const OtpApproversTab: React.FC<OtpApproversTabProps> = ({
  branchId,
  branchName,
  users,
}) => {
  const { confirm, confirmDialog } = useConfirmAction();
  const [configs, setConfigs] = useState<OtpApproverConfigModel[]>([]);
  const [roleApprovers, setRoleApprovers] = useState<RoleEligibleApproverModel[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [targetType, setTargetType] = useState<'USER' | 'PHONE'>('USER');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [allowDiscount, setAllowDiscount] = useState(true);
  const [allowVoid, setAllowVoid] = useState(true);
  const [allowReducePrinted, setAllowReducePrinted] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!branchId) return;
    setIsLoading(true);
    try {
      const data = await listOtpApproverConfigs(branchId);
      setConfigs(data.configs || []);
      setRoleApprovers(data.role_approvers || []);
    } catch {
      toast.error('Failed to load POS OTP approvers');
    } finally {
      setIsLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const usersWithPhone = users.filter((u) => u.status === 'ACTIVE' && Boolean(u.phone));

  const openAddModal = (type: 'USER' | 'PHONE') => {
    setTargetType(type);
    setSelectedUserId(usersWithPhone[0] ? String(usersWithPhone[0].id) : '');
    setLabel('');
    setPhone('');
    setAllowDiscount(true);
    setAllowVoid(true);
    setAllowReducePrinted(true);
    setIsAddModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) {
      toast.error('Select a branch first');
      return;
    }
    if (!allowDiscount && !allowVoid && !allowReducePrinted) {
      toast.error('Enable at least one approval action');
      return;
    }
    setIsSaving(true);
    try {
      await createOtpApproverConfig({
        branch_id: branchId,
        target_type: targetType,
        user_id: targetType === 'USER' ? Number(selectedUserId) : undefined,
        label: label.trim() || undefined,
        phone: targetType === 'PHONE' ? phone.trim() : undefined,
        allow_discount: allowDiscount,
        allow_void: allowVoid,
        allow_reduce_printed: allowReducePrinted,
      });
      toast.success('OTP approver added for this branch');
      setIsAddModalOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to add OTP approver');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAction = async (
    row: OtpApproverConfigModel,
    field: 'allow_discount' | 'allow_void' | 'allow_reduce_printed' | 'is_active',
  ) => {
    try {
      const updated = await updateOtpApproverConfig(row.id, { [field]: !row[field] });
      setConfigs((prev) => prev.map((c) => (c.id === row.id ? updated : c)));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update OTP approver');
    }
  };

  const handleDelete = (row: OtpApproverConfigModel) => {
    confirm({
      title: 'Remove OTP Approver?',
      description: `Remove "${row.label}" from ${branchName}'s POS OTP approver list?`,
      confirmLabel: 'Remove',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteOtpApproverConfig(row.id);
          toast.success('OTP approver removed');
          await loadData();
        } catch (err: any) {
          toast.error(err?.response?.data?.message || 'Failed to remove OTP approver');
        }
      },
    });
  };

  const columns: Column<OtpApproverConfigModel>[] = [
    {
      key: 'label',
      header: 'Approver',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary-light border border-primary-border flex items-center justify-center text-primary">
            {row.target_type === 'PHONE' ? (
              <PhoneIcon className="w-4 h-4" />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="font-semibold text-ink">{row.label}</div>
            <div className="text-xs text-ink-muted">{row.masked_phone || '—'}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (row) => (
        <Badge variant={row.target_type === 'PHONE' ? 'warning' : 'primary'}>
          {row.target_type === 'PHONE' ? 'Custom Phone' : 'User'}
        </Badge>
      ),
    },
    {
      key: 'actions_allowed',
      header: 'Allowed OTP Actions',
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={row.allow_discount ? 'primary' : 'ghost'}
            className="text-xs px-2 py-1"
            onClick={() => handleToggleAction(row, 'allow_discount')}
          >
            Discount
          </Button>
          <Button
            type="button"
            size="sm"
            variant={row.allow_void ? 'primary' : 'ghost'}
            className="text-xs px-2 py-1"
            onClick={() => handleToggleAction(row, 'allow_void')}
          >
            Void Bill
          </Button>
          <Button
            type="button"
            size="sm"
            variant={row.allow_reduce_printed ? 'primary' : 'ghost'}
            className="text-xs px-2 py-1"
            onClick={() => handleToggleAction(row, 'allow_reduce_printed')}
          >
            Edit Printed
          </Button>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => handleToggleAction(row, 'is_active')}
        >
          <Badge variant={row.is_active ? 'success' : 'danger'}>
            {row.is_active ? 'Active' : 'Paused'}
          </Badge>
        </Button>
      ),
    },
    {
      key: 'delete',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="border border-danger-border text-danger hover:bg-danger-bg"
          onClick={() => handleDelete(row)}
          title="Remove Approver"
        >
          <TrashIcon className="w-4 h-4" />
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Assign specific users or standalone phone numbers to receive POS OTP codes for{' '}
          <strong className="text-ink">{branchName || 'this branch'}</strong>. Roles with the{' '}
          <code className="px-1 py-0.5 rounded bg-surface-subtle text-ink">pos.approve_otp</code>{' '}
          permission are included automatically below.
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => openAddModal('PHONE')}>
            <PhoneIcon className="w-4 h-4" />
            <span>Add Phone</span>
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={() => openAddModal('USER')}>
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            <span>Add User</span>
          </Button>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={configs}
        keyExtractor={(r) => String(r.id)}
        isLoading={isLoading}
        emptyMessage="No custom OTP approvers configured for this branch yet."
      />

      <div className="rounded-xl border border-theme bg-surface-subtle p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-bold text-ink">
            Automatic Role-Based Approvers ({roleApprovers.length})
          </h3>
        </div>
        {roleApprovers.length === 0 ? (
          <p className="text-xs text-ink-muted">
            No users in this branch currently hold a role with <code>pos.approve_otp</code> and a
            phone number.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {roleApprovers.map((ra) => (
              <div
                key={ra.user_id}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-theme text-xs"
              >
                <span className="font-semibold text-ink">{ra.name}</span>
                <Badge variant="neutral">{ra.role.replace(/_/g, ' ')}</Badge>
                <span className="text-ink-muted">{ra.masked_phone}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={targetType === 'PHONE' ? `Add Phone Approver (${branchName})` : `Add User Approver (${branchName})`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-subtle border border-theme">
            <Button
              type="button"
              size="sm"
              variant={targetType === 'USER' ? 'primary' : 'ghost'}
              className="w-full justify-center"
              onClick={() => setTargetType('USER')}
            >
              Existing User
            </Button>
            <Button
              type="button"
              size="sm"
              variant={targetType === 'PHONE' ? 'primary' : 'ghost'}
              className="w-full justify-center"
              onClick={() => setTargetType('PHONE')}
            >
              Custom Phone
            </Button>
          </div>

          {targetType === 'USER' ? (
            <>
              <Select
                label="Select Staff User (with phone)"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                options={usersWithPhone.map((u) => ({
                  value: String(u.id),
                  label: `${u.name} (${u.phone})`,
                }))}
              />
              <Input
                label="Display Label (optional)"
                placeholder="Defaults to user's name"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </>
          ) : (
            <>
              <Input
                label="Approver Label"
                placeholder="e.g. Owner Duty Phone"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
              <Input
                label="Mobile Number"
                placeholder="e.g. 0771234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </>
          )}

          <div className="space-y-2 pt-1">
            <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted">
              Allowed POS Actions
            </span>
            <Checkbox
              label="Approve Discounts"
              checked={allowDiscount}
              onChange={(e) => setAllowDiscount(e.target.checked)}
            />
            <Checkbox
              label="Approve Bill Voids"
              checked={allowVoid}
              onChange={(e) => setAllowVoid(e.target.checked)}
            />
            <Checkbox
              label="Approve Reducing / Editing Sent (Printed) Items"
              checked={allowReducePrinted}
              onChange={(e) => setAllowReducePrinted(e.target.checked)}
            />
          </div>

          <Button type="submit" variant="primary" className="w-full" isLoading={isSaving}>
            Save Approver
          </Button>
        </form>
      </Modal>
      {confirmDialog}
    </div>
  );
};
