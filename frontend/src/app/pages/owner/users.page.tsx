import React, { useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import {
  useCustomersUseCase,
  useStaffUsersUseCase,
} from '@/app/domain/pos/use-pos-admin.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { Modal } from '@/atomic/obj.modal';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  UsersIcon,
  UserGroupIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import type { CustomerModel, StaffUserModel } from '@/app/models/pos.model';

export const UsersPage: React.FC = () => {
  const { activeBranch } = useBranch();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0);

  const [activeTab, setActiveTab] = useState<'staff' | 'customers'>('staff');
  const [customerSearch, setCustomerSearch] = useState('');

  const {
    users,
    isLoading: isUsersLoading,
    createUser,
    updateUser,
    deleteUser,
    isSaving: isSavingUser,
  } = useStaffUsersUseCase();

  const {
    customers,
    isLoading: isCustomersLoading,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    isSaving: isSavingCustomer,
  } = useCustomersUseCase(customerSearch);

  // Staff Modal State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUserModel | null>(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<'RESTAURANT_OWNER' | 'BRANCH_MANAGER' | 'STAFF'>('STAFF');
  const [userStatus, setUserStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');

  // Customer Modal State
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerModel | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [custSmsOptIn, setCustSmsOptIn] = useState(true);

  const openUserModal = (u: StaffUserModel | null = null) => {
    setEditingUser(u);
    if (u) {
      setUserName(u.name);
      setUserEmail(u.email);
      setUserPhone(u.phone || '');
      setUserPassword('');
      setUserRole(u.role);
      setUserStatus(u.status);
    } else {
      setUserName('');
      setUserEmail('');
      setUserPhone('');
      setUserPassword('');
      setUserRole('STAFF');
      setUserStatus('ACTIVE');
    }
    setIsUserModalOpen(true);
  };

  const openCustomerModal = (c: CustomerModel | null = null) => {
    setEditingCustomer(c);
    if (c) {
      setCustName(c.name);
      setCustPhone(c.phone);
      setCustNotes(c.notes || '');
      setCustSmsOptIn(c.smsOptIn);
    } else {
      setCustName('');
      setCustPhone('');
      setCustNotes('');
      setCustSmsOptIn(true);
    }
    setIsCustomerModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        await updateUser({
          id: editingUser.id,
          payload: {
            name: userName.trim(),
            email: userEmail.trim(),
            phone: userPhone.trim() || undefined,
            password: userPassword.trim() || undefined,
            role: userRole,
            status: userStatus,
          },
        });
        toast.success('User updated!');
      } else {
        if (!userPassword.trim() || userPassword.trim().length < 6) {
          toast.error('Password must be at least 6 characters.');
          return;
        }
        await createUser({
          name: userName.trim(),
          email: userEmail.trim(),
          phone: userPhone.trim() || undefined,
          password: userPassword.trim(),
          role: userRole,
        });
        toast.success('User created!');
      }
      setIsUserModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save user.');
    }
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCustomer) {
        await updateCustomer({
          id: editingCustomer.id,
          payload: {
            name: custName.trim(),
            phone: custPhone.trim(),
            notes: custNotes.trim(),
            smsOptIn: custSmsOptIn,
          },
        });
        toast.success('Customer updated!');
      } else {
        await createCustomer({
          branchId: branchId || undefined,
          name: custName.trim(),
          phone: custPhone.trim(),
          notes: custNotes.trim(),
          smsOptIn: custSmsOptIn,
        });
        toast.success('Customer registered!');
      }
      setIsCustomerModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save customer.');
    }
  };

  const staffColumns: Column<StaffUserModel>[] = [
    {
      key: 'name',
      header: 'User',
      render: (row) => (
        <div>
          <div className="font-bold text-ink">{row.name}</div>
          <div className="text-xs text-ink-muted">{row.email}</div>
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Mobile (Discount OTP)',
      render: (row) =>
        row.phone ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <PhoneIcon className="w-3.5 h-3.5 text-primary" />
            {row.phone}
          </span>
        ) : (
          <span className="text-xs text-ink-muted">Not set</span>
        ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => (
        <Badge
          variant={
            row.role === 'RESTAURANT_OWNER'
              ? 'primary'
              : row.role === 'BRANCH_MANAGER'
              ? 'info'
              : 'default'
          }
          size="sm"
        >
          {row.role.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'ACTIVE' ? 'success' : 'danger'} size="sm">
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            rounded="lg"
            onClick={() => openUserModal(row)}
            className="border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink"
            title="Edit User"
          >
            <PencilIcon className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            rounded="lg"
            onClick={async () => {
              if (!window.confirm(`Delete user ${row.name}?`)) return;
              try {
                await deleteUser(row.id);
                toast.success('User deleted.');
              } catch (err: any) {
                toast.error(err?.message || 'Cannot delete user.');
              }
            }}
            className="border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete User"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  const customerColumns: Column<CustomerModel>[] = [
    {
      key: 'name',
      header: 'Customer Name',
      render: (row) => (
        <div>
          <div className="font-bold text-ink">{row.name}</div>
          {row.notes && <div className="text-xs text-ink-muted">{row.notes}</div>}
        </div>
      ),
    },
    {
      key: 'phone',
      header: 'Mobile Number',
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
          <PhoneIcon className="w-3.5 h-3.5 text-primary" />
          {row.phone}
        </span>
      ),
    },
    {
      key: 'smsOptIn',
      header: 'Promo SMS',
      render: (row) => (
        <Badge variant={row.smsOptIn ? 'success' : 'default'} size="sm">
          {row.smsOptIn ? 'Opted In' : 'Opted Out'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            rounded="lg"
            onClick={() => openCustomerModal(row)}
            className="border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink"
            title="Edit Customer"
          >
            <PencilIcon className="w-4 h-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            rounded="lg"
            onClick={async () => {
              if (!window.confirm(`Delete customer ${row.name}?`)) return;
              try {
                await deleteCustomer(row.id);
                toast.success('Customer deleted.');
              } catch (err: any) {
                toast.error(err?.message || 'Cannot delete customer.');
              }
            }}
            className="border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete Customer"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Customers"
        badge={activeBranch?.name}
        subtitle="Manage staff accounts, SMS discount approvers, and registered POS customers for loyalty & promo campaigns."
        actions={
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as 'staff' | 'customers')}
            items={[
              { key: 'staff', label: 'Staff & Approvers', count: users.length, icon: UsersIcon },
              { key: 'customers', label: 'Customers', count: customers.length, icon: UserGroupIcon },
            ]}
          />
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {activeTab === 'customers' ? (
          <SearchBar
            value={customerSearch}
            onChange={setCustomerSearch}
            onClear={() => setCustomerSearch('')}
            placeholder="Search customers by name or mobile..."
            className="max-w-sm w-full"
          />
        ) : (
          <p className="text-xs text-ink-muted">
            Owners and Branch Managers with a mobile number appear as SMS OTP approvers for POS discounts.
          </p>
        )}

        <Button
          type="button"
          variant="primary"
          size="md"
          rounded="lg"
          onClick={() => (activeTab === 'staff' ? openUserModal(null) : openCustomerModal(null))}
        >
          <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          <span>{activeTab === 'staff' ? 'Add Staff / Approver' : 'Add Customer'}</span>
        </Button>
      </div>

      {activeTab === 'staff' ? (
        <DataTable
          columns={staffColumns}
          data={users}
          keyExtractor={(r) => String(r.id)}
          isLoading={isUsersLoading}
          emptyMessage="No staff users found."
        />
      ) : (
        <DataTable
          columns={customerColumns}
          data={customers}
          keyExtractor={(r) => String(r.id)}
          isLoading={isCustomersLoading}
          emptyMessage="No customers registered yet."
        />
      )}

      {/* Staff Modal */}
      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title={editingUser ? 'Edit Staff / Approver' : 'Add Staff / Approver'}
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <Input
            label="Full Name"
            placeholder="e.g. Kasun Perera"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            required
          />
          <Input
            label="Email Address"
            type="email"
            placeholder="kasun@restaurant.com"
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            required
          />
          <Input
            label="Mobile Number (for SMS Discount OTP)"
            placeholder="+94 77 123 4567"
            value={userPhone}
            onChange={(e) => setUserPhone(e.target.value)}
          />
          <Input
            label={editingUser ? 'New Password (leave blank to keep)' : 'Password'}
            type="password"
            placeholder="Minimum 6 characters"
            value={userPassword}
            onChange={(e) => setUserPassword(e.target.value)}
            required={!editingUser}
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Role"
              value={userRole}
              onChange={(e) => setUserRole(e.target.value as any)}
              options={[
                { value: 'STAFF', label: 'Staff / Cashier' },
                { value: 'BRANCH_MANAGER', label: 'Branch Manager (Approver)' },
                { value: 'RESTAURANT_OWNER', label: 'Owner (Approver)' },
              ]}
            />
            {editingUser && (
              <Select
                label="Status"
                value={userStatus}
                onChange={(e) => setUserStatus(e.target.value as any)}
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'SUSPENDED', label: 'Suspended' },
                ]}
              />
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={() => setIsUserModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              rounded="full"
              disabled={isSavingUser}
              isLoading={isSavingUser}
            >
              {editingUser ? 'Save Changes' : 'Create User'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Customer Modal */}
      <Modal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Register Customer'}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          <Input
            label="Customer Name"
            placeholder="e.g. Nimal Silva"
            value={custName}
            onChange={(e) => setCustName(e.target.value)}
            required
          />
          <Input
            label="Mobile Number"
            placeholder="e.g. 0771234567"
            value={custPhone}
            onChange={(e) => setCustPhone(e.target.value)}
            required
          />
          <Input
            label="Notes (Optional)"
            placeholder="e.g. VIP regular, prefers spicy"
            value={custNotes}
            onChange={(e) => setCustNotes(e.target.value)}
          />
          <Checkbox
            id="cust-sms-opt-in"
            checked={custSmsOptIn}
            onChange={(e) => setCustSmsOptIn(e.target.checked)}
            label="Allow Promotional SMS"
            description="Customer can receive future promo & offer SMS campaigns."
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={() => setIsCustomerModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              rounded="full"
              disabled={isSavingCustomer}
              isLoading={isSavingCustomer}
            >
              {editingCustomer ? 'Save Changes' : 'Register Customer'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
