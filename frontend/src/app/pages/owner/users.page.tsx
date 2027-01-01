import React, { useMemo, useState } from 'react';
import { useBranch } from '@/contexts/BranchContext';
import {
  useCustomersUseCase,
  useRolesAndPermissionsUseCase,
  useStaffUsersUseCase,
} from '@/app/domain/pos/use-pos-admin.use-case';
import { PageHeader } from '@/atomic/mol.page-header';
import { Tabs } from '@/atomic/mol.tabs';
import { SearchBar } from '@/atomic/mol.search-bar';
import { DataTable, type Column } from '@/atomic/obj.data-table';
import { PaginationBar } from '@/app/components/shared/pagination-bar.component';
import { Modal } from '@/atomic/obj.modal';
import { useConfirmAction } from '@/atomic/obj.confirm-dialog';
import { Input } from '@/atomic/atm.input';
import { Select } from '@/atomic/atm.select';
import { Checkbox } from '@/atomic/atm.checkbox';
import { Button } from '@/atomic/atm.button';
import { Badge } from '@/atomic/atm.badge';
import toast from 'react-hot-toast';
import {
  UsersIcon,
  UserGroupIcon,
  UserPlusIcon,
  ShieldCheckIcon,
  PlusIcon,
  PencilIcon,
  TrashIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';
import type { CustomerModel, RoleModel, StaffUserModel } from '@/app/models/pos.model';
import { OtpApproversTab } from '@/app/components/pos/otp-approvers-tab.component';

export const UsersPage: React.FC = () => {
  const { activeBranch, branches } = useBranch();
  const { confirm, confirmDialog } = useConfirmAction();
  const branchId = Number(activeBranch?._id || activeBranch?.id || 0);

  const [activeTab, setActiveTab] = useState<'staff' | 'roles' | 'customers' | 'otp_approvers'>('staff');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const customerPageSize = 20;

  const {
    users,
    isLoading: isUsersLoading,
    createUser,
    updateUser,
    deleteUser,
    bulkAssignRole,
    isBulkAssigning,
    isSaving: isSavingUser,
  } = useStaffUsersUseCase();

  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [bulkTargetRoleId, setBulkTargetRoleId] = useState('');

  const {
    customers,
    total: customersTotal,
    isLoading: isCustomersLoading,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    isSaving: isSavingCustomer,
  } = useCustomersUseCase(customerSearch, {
    skip: (customerPage - 1) * customerPageSize,
    limit: customerPageSize,
  });

  const {
    permissions,
    roles,
    isLoading: isRolesLoading,
    createRole,
    updateRole,
    deleteRole,
    isSavingRole,
  } = useRolesAndPermissionsUseCase();

  // Staff Modal State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StaffUserModel | null>(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRoleValue, setUserRoleValue] = useState<string>('STAFF');
  const [userBranchIds, setUserBranchIds] = useState<number[]>([]);
  const [userStatus, setUserStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');

  // Role Modal State
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleModel | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<string[]>([]);

  // Assign Users to Role Modal State
  const [assigningRole, setAssigningRole] = useState<RoleModel | null>(null);
  const [assignSearch, setAssignSearch] = useState('');
  const [assignSelectedIds, setAssignSelectedIds] = useState<number[]>([]);

  const filteredUsers = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (staffRoleFilter) {
        const matchesRoleId = String(u.roleId || '') === staffRoleFilter;
        const matchesRoleName = (u.roleName || u.role) === staffRoleFilter;
        if (!matchesRoleId && !matchesRoleName) return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      );
    });
  }, [users, staffSearch, staffRoleFilter]);

  const toggleSelectUser = (id: number) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredUsers.map((u) => u.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedUserIds.includes(id));
    if (allSelected) {
      setSelectedUserIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedUserIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleBulkAssign = async () => {
    const targetRoleId = Number(bulkTargetRoleId || roles[0]?.id || 0);
    if (!targetRoleId || selectedUserIds.length === 0) return;
    try {
      const res = await bulkAssignRole({ userIds: selectedUserIds, roleId: targetRoleId });
      toast.success(`Assigned ${res.roleName.replace(/_/g, ' ')} to ${res.updatedCount} user(s)`);
      setSelectedUserIds([]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Bulk assignment failed');
    }
  };

  const openAssignRoleModal = (r: RoleModel) => {
    setAssigningRole(r);
    setAssignSearch('');
    setAssignSelectedIds([]);
  };

  const handleConfirmAssignToRole = async () => {
    if (!assigningRole || assignSelectedIds.length === 0) return;
    try {
      const res = await bulkAssignRole({ userIds: assignSelectedIds, roleId: assigningRole.id });
      toast.success(`Assigned ${assigningRole.name.replace(/_/g, ' ')} to ${res.updatedCount} user(s)`);
      setAssigningRole(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to assign users');
    }
  };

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
      if (u.roleId) {
        setUserRoleValue(`id:${u.roleId}`);
      } else {
        const matched = roles.find((r) => r.name === u.role);
        setUserRoleValue(matched ? `id:${matched.id}` : `name:${u.role}`);
      }
      setUserStatus(u.status);
      setUserBranchIds(Array.isArray(u.branchIds) ? u.branchIds : []);
    } else {
      setUserName('');
      setUserEmail('');
      setUserPhone('');
      setUserPassword('');
      const staffRole = roles.find((r) => r.name === 'STAFF');
      setUserRoleValue(staffRole ? `id:${staffRole.id}` : 'name:STAFF');
      setUserStatus('ACTIVE');
      // Default new staff to the currently active branch
      setUserBranchIds(branchId > 0 ? [branchId] : []);
    }
    setIsUserModalOpen(true);
  };

  const openRoleModal = (r: RoleModel | null = null) => {
    setEditingRole(r);
    if (r) {
      setRoleName(r.name);
      setRoleDesc(r.description || '');
      setRolePerms(r.permissionAreas);
    } else {
      setRoleName('');
      setRoleDesc('');
      setRolePerms(['dashboard.view']);
    }
    setIsRoleModalOpen(true);
  };

  const toggleRolePerm = (area: string) => {
    setRolePerms((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area],
    );
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRole) {
        await updateRole({
          id: editingRole.id,
          payload: {
            name: roleName.trim(),
            description: roleDesc.trim(),
            permissionAreas: rolePerms,
          },
        });
        toast.success('Role updated!');
      } else {
        await createRole({
          name: roleName.trim(),
          description: roleDesc.trim(),
          permissionAreas: rolePerms,
        });
        toast.success('Role created!');
      }
      setIsRoleModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save role.');
    }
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
    const isRoleId = userRoleValue.startsWith('id:');
    const roleId = isRoleId ? Number(userRoleValue.slice(3)) : undefined;
    const roleStr = !isRoleId ? userRoleValue.replace(/^name:/, '') : undefined;

    try {
      if (editingUser) {
        await updateUser({
          id: editingUser.id,
          payload: {
            name: userName.trim(),
            email: userEmail.trim(),
            phone: userPhone.trim() || undefined,
            password: userPassword.trim() || undefined,
            role: roleStr,
            roleId,
            branchIds: userBranchIds,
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
          role: roleStr,
          roleId,
          branchIds: userBranchIds,
        });
        toast.success('User created!');
      }
      setIsUserModalOpen(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save user.');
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
      key: 'select',
      header: 'Select',
      render: (row) => (
        <Checkbox
          id={`select-user-${row.id}`}
          checked={selectedUserIds.includes(row.id)}
          onChange={() => toggleSelectUser(row.id)}
          label=""
        />
      ),
    },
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
          {(row.roleName || row.role).replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'branches',
      header: 'Assigned Branches',
      render: (row) => {
        if (row.role === 'RESTAURANT_OWNER' || !row.branchNames || row.branchNames.length === 0) {
          return (
            <Badge variant="info" size="sm">
              All Branches
            </Badge>
          );
        }
        return (
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {row.branchNames.map((bName) => (
              <Badge key={bName} variant="default" size="sm">
                {bName}
              </Badge>
            ))}
          </div>
        );
      },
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
            onClick={() =>
              confirm({
                title: 'Delete User',
                message: `Delete user "${row.name}"?`,
                confirmLabel: 'Delete',
                loadingLabel: 'Deleting...',
                variant: 'danger',
                successMessage: 'User deleted.',
                errorMessage: 'Cannot delete user.',
                onConfirm: async () => {
                  await deleteUser(row.id);
                },
              })
            }
            className="border border-danger-border text-danger hover:bg-danger-bg"
            title="Delete User"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        </div>
      ),
    },
  ];

  const roleColumns: Column<RoleModel>[] = [
    {
      key: 'name',
      header: 'Role Name',
      render: (row) => (
        <div>
          <div className="font-bold text-ink flex items-center gap-2">
            <span>{row.name.replace(/_/g, ' ')}</span>
            <Badge variant={row.isSystem ? 'info' : 'primary'} size="sm">
              {row.isSystem ? 'System' : 'Custom'}
            </Badge>
          </div>
          {row.description && <div className="text-xs text-ink-muted">{row.description}</div>}
        </div>
      ),
    },
    {
      key: 'permissions',
      header: 'Permissions / Access',
      render: (row) => (
        <div className="flex flex-wrap gap-1 max-w-md">
          {row.permissionAreas.length > 0 ? (
            row.permissionAreas.map((area) => (
              <Badge key={area} variant="default" size="sm">
                {area}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-ink-muted">No permissions assigned</span>
          )}
        </div>
      ),
    },
    {
      key: 'userCount',
      header: 'Users',
      render: (row) => <span className="text-xs font-bold text-ink">{row.userCount}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        const isProtectedOwner = row.name === 'RESTAURANT_OWNER' || row.name === 'SUPER_ADMIN';
        const isBuiltIn =
          row.isSystem ||
          row.name === 'RESTAURANT_OWNER' ||
          row.name === 'BRANCH_MANAGER' ||
          row.name === 'STAFF';
        if (isProtectedOwner) {
          return <span className="text-xs text-ink-muted">Full Access</span>;
        }
        return (
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              rounded="lg"
              onClick={() => openAssignRoleModal(row)}
              className="border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink"
              title="Assign Multiple Users to Role"
            >
              <UserPlusIcon className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              rounded="lg"
              onClick={() => openRoleModal(row)}
              className="border border-theme text-ink-secondary hover:bg-surface-hover hover:text-ink"
              title="Edit Role Permissions"
            >
              <PencilIcon className="w-4 h-4" />
            </Button>
            {!isBuiltIn && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                rounded="lg"
                onClick={() =>
                  confirm({
                    title: 'Delete Role',
                    message: `Delete role "${row.name}"?`,
                    confirmLabel: 'Delete',
                    loadingLabel: 'Deleting...',
                    variant: 'danger',
                    successMessage: 'Role deleted.',
                    errorMessage: 'Cannot delete role.',
                    onConfirm: async () => {
                      await deleteRole(row.id);
                    },
                  })
                }
                className="border border-danger-border text-danger hover:bg-danger-bg"
                title="Delete Role"
              >
                <TrashIcon className="w-4 h-4" />
              </Button>
            )}
          </div>
        );
      },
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
            onClick={() =>
              confirm({
                title: 'Delete Customer',
                message: `Delete customer "${row.name}"?`,
                confirmLabel: 'Delete',
                loadingLabel: 'Deleting...',
                variant: 'danger',
                successMessage: 'Customer deleted.',
                errorMessage: 'Cannot delete customer.',
                onConfirm: async () => {
                  await deleteCustomer(row.id);
                },
              })
            }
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
        title="Users, Roles & Customers"
        badge={activeBranch?.name}
        subtitle="Create custom roles with module access, assign roles to staff, and manage registered POS customers."
        actions={
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(k as 'staff' | 'roles' | 'customers' | 'otp_approvers')}
            items={[
              { key: 'staff', label: 'Staff & Approvers', count: users.length, icon: UsersIcon },
              { key: 'roles', label: 'Roles & Permissions', count: roles.length, icon: ShieldCheckIcon },
              { key: 'otp_approvers', label: 'POS OTP Approvers', icon: PhoneIcon },
              { key: 'customers', label: 'Customers', count: customersTotal, icon: UserGroupIcon },
            ]}
          />
        }
      />

      {activeTab !== 'otp_approvers' && (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {activeTab === 'customers' ? (
          <SearchBar
            value={customerSearch}
            onChange={(val) => {
              setCustomerSearch(val);
              setCustomerPage(1);
            }}
            onClear={() => {
              setCustomerSearch('');
              setCustomerPage(1);
            }}
            placeholder="Search customers by name or mobile..."
            className="max-w-sm w-full"
          />
        ) : activeTab === 'roles' ? (
          <p className="text-xs text-ink-muted">
            Create custom roles, edit permissions, or click the +User icon on any role to bulk-assign multiple staff.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <SearchBar
              value={staffSearch}
              onChange={setStaffSearch}
              onClear={() => setStaffSearch('')}
              placeholder="Search staff by name, email, or phone..."
              className="max-w-xs w-full"
            />
            <div className="w-48">
              <Select
                label=""
                value={staffRoleFilter}
                onChange={(e) => setStaffRoleFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Roles' },
                  ...roles.map((r) => ({
                    value: String(r.id),
                    label: r.name.replace(/_/g, ' '),
                  })),
                ]}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              rounded="lg"
              onClick={toggleSelectAllFiltered}
            >
              {filteredUsers.length > 0 &&
              filteredUsers.every((u) => selectedUserIds.includes(u.id))
                ? 'Deselect Filtered'
                : `Select All (${filteredUsers.length})`}
            </Button>
          </div>
        )}

        <Button
          type="button"
          variant="primary"
          size="md"
          rounded="lg"
          onClick={() =>
            activeTab === 'staff'
              ? openUserModal(null)
              : activeTab === 'roles'
              ? openRoleModal(null)
              : openCustomerModal(null)
          }
        >
          <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          <span>
            {activeTab === 'staff'
              ? 'Add Staff / User'
              : activeTab === 'roles'
              ? 'Create Role'
              : 'Add Customer'}
          </span>
        </Button>
      </div>
      )}

      {activeTab === 'staff' && selectedUserIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3">
          <span className="text-xs font-bold text-ink">
            {selectedUserIds.length} user(s) selected for bulk role assignment
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-52">
              <Select
                label=""
                value={bulkTargetRoleId || String(roles[0]?.id || '')}
                onChange={(e) => setBulkTargetRoleId(e.target.value)}
                options={roles.map((r) => ({
                  value: String(r.id),
                  label: r.name.replace(/_/g, ' '),
                }))}
              />
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              rounded="lg"
              isLoading={isBulkAssigning}
              onClick={handleBulkAssign}
            >
              Assign Role to Selected
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedUserIds([])}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {activeTab === 'staff' ? (
        <DataTable
          columns={staffColumns}
          data={filteredUsers}
          keyExtractor={(r) => String(r.id)}
          isLoading={isUsersLoading}
          emptyMessage="No staff users match your filter."
        />
      ) : activeTab === 'roles' ? (
        <DataTable
          columns={roleColumns}
          data={roles}
          keyExtractor={(r) => String(r.id)}
          isLoading={isRolesLoading}
          emptyMessage="No roles defined yet."
        />
      ) : activeTab === 'otp_approvers' ? (
        <OtpApproversTab
          branchId={branchId}
          branchName={activeBranch?.name || ''}
          users={users}
        />
      ) : (
        <>
          <DataTable
            columns={customerColumns}
            data={customers}
            keyExtractor={(r) => String(r.id)}
            isLoading={isCustomersLoading}
            emptyMessage="No customers registered yet."
          />
          <PaginationBar
            page={customerPage}
            pageSize={customerPageSize}
            total={customersTotal}
            onPageChange={setCustomerPage}
            itemLabel="customers"
          />
        </>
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
            label="Username (or Email)"
            type="text"
            placeholder="e.g. kasun or kasun@restaurant.com"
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
              value={userRoleValue}
              onChange={(e) => setUserRoleValue(e.target.value)}
              options={
                roles.length > 0
                  ? roles.map((r) => ({
                      value: `id:${r.id}`,
                      label: `${r.name.replace(/_/g, ' ')}${r.isSystem ? ' (System)' : ''}`,
                    }))
                  : [
                      { value: 'name:STAFF', label: 'Staff / Cashier' },
                      { value: 'name:BRANCH_MANAGER', label: 'Branch Manager' },
                      { value: 'name:RESTAURANT_OWNER', label: 'Restaurant Owner' },
                    ]
              }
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
          {branches.length > 0 && !userRoleValue.includes('RESTAURANT_OWNER') && (
            <div className="space-y-2 rounded-xl border border-theme bg-surface-subtle/50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                  Assigned Branches ({userBranchIds.length === 0 ? 'All Branches' : userBranchIds.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setUserBranchIds([])}
                >
                  All Branches
                </Button>
              </div>
              <p className="text-[11px] text-ink-muted">
                Leave unchecked to grant access to all branches. Assign 1 branch to lock POS directly to that branch.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                {branches.map((b: any) => {
                  const bid = Number(b._id || b.id);
                  const checked = userBranchIds.includes(bid);
                  return (
                    <Checkbox
                      key={bid}
                      id={`staff-branch-${bid}`}
                      checked={checked}
                      onChange={() =>
                        setUserBranchIds((prev) =>
                          prev.includes(bid) ? prev.filter((id) => id !== bid) : [...prev, bid],
                        )
                      }
                      label={b.name}
                    />
                  );
                })}
              </div>
            </div>
          )}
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

      {/* Role & Permissions Modal */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={editingRole ? `Edit Role: ${editingRole.name}` : 'Create Custom Role'}
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <Input
            label="Role Name"
            placeholder="e.g. Accountant, Floor Manager, Cashier"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            disabled={
              editingRole?.name === 'BRANCH_MANAGER' || editingRole?.name === 'STAFF'
            }
            required
          />
          <Input
            label="Description (Optional)"
            placeholder="What responsibilities this role handles"
            value={roleDesc}
            onChange={(e) => setRoleDesc(e.target.value)}
          />
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
                Module Permissions ({rolePerms.length} selected)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRolePerms(permissions.map((p) => p.area))}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRolePerms([])}
                >
                  Clear
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto rounded-xl border border-theme bg-surface-subtle/50 p-3">
              {permissions.map((perm) => (
                <Checkbox
                  key={perm.area}
                  id={`perm-${perm.area}`}
                  checked={rolePerms.includes(perm.area)}
                  onChange={() => toggleRolePerm(perm.area)}
                  label={perm.name}
                  description={perm.area}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              rounded="full"
              onClick={() => setIsRoleModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              rounded="full"
              disabled={isSavingRole}
              isLoading={isSavingRole}
            >
              {editingRole ? 'Save Role' : 'Create Role'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Multiple Users to Role Modal */}
      <Modal
        isOpen={Boolean(assigningRole)}
        onClose={() => setAssigningRole(null)}
        title={`Assign Users to ${assigningRole?.name.replace(/_/g, ' ') || ''}`}
      >
        <div className="space-y-4">
          <SearchBar
            value={assignSearch}
            onChange={setAssignSearch}
            onClear={() => setAssignSearch('')}
            placeholder="Search users by name or email..."
          />
          <div className="max-h-72 overflow-y-auto space-y-2 rounded-xl border border-theme bg-surface-subtle/50 p-3">
            {users
              .filter((u) => {
                const q = assignSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  u.name.toLowerCase().includes(q) ||
                  u.email.toLowerCase().includes(q)
                );
              })
              .map((u) => (
                <Checkbox
                  key={u.id}
                  id={`assign-role-user-${u.id}`}
                  checked={assignSelectedIds.includes(u.id)}
                  onChange={() =>
                    setAssignSelectedIds((prev) =>
                      prev.includes(u.id) ? prev.filter((x) => x !== u.id) : [...prev, u.id],
                    )
                  }
                  label={`${u.name} (${u.email})`}
                  description={`Current role: ${(u.roleName || u.role).replace(/_/g, ' ')}`}
                />
              ))}
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-ink-muted">
              {assignSelectedIds.length} user(s) selected
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                rounded="full"
                onClick={() => setAssigningRole(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                rounded="full"
                disabled={assignSelectedIds.length === 0 || isBulkAssigning}
                isLoading={isBulkAssigning}
                onClick={handleConfirmAssignToRole}
              >
                Assign Selected ({assignSelectedIds.length})
              </Button>
            </div>
          </div>
        </div>
      </Modal>
      {confirmDialog}
    </div>
  );
};
