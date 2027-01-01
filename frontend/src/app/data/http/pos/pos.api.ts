import { apiClient } from '@/app/core/http/api-client';
import type {
  CustomerModel,
  PermissionModel,
  PrintRoutingDataModel,
  PrintStationModel,
  RoleModel,
  StaffUserModel,
} from '@/app/models/pos.model';

function mapCustomer(raw: any): CustomerModel {
  return {
    id: Number(raw.id),
    restaurantId: Number(raw.restaurant_id),
    branchId: raw.branch_id ?? null,
    name: raw.name || '',
    phone: raw.phone || '',
    notes: raw.notes || '',
    smsOptIn: Boolean(raw.sms_opt_in ?? true),
    isActive: Boolean(raw.is_active ?? true),
    createdAt: raw.created_at || '',
  };
}

function mapStaffUser(raw: any): StaffUserModel {
  return {
    id: Number(raw.id),
    name: raw.name || '',
    email: raw.email || '',
    phone: raw.phone || null,
    role: raw.role || 'STAFF',
    roleId: raw.role_id ?? null,
    roleName: raw.role_name || raw.role || 'STAFF',
    branchIds: Array.isArray(raw.branch_ids) ? raw.branch_ids.map(Number) : [],
    branchNames: Array.isArray(raw.branch_names) ? raw.branch_names : [],
    status: raw.status || 'ACTIVE',
    restaurantId: raw.restaurant_id ?? null,
    createdAt: raw.created_at || '',
  };
}

function mapStation(raw: any): PrintStationModel {
  return {
    id: Number(raw.id),
    restaurantId: Number(raw.restaurant_id),
    branchId: Number(raw.branch_id),
    code: raw.code || '',
    name: raw.name || '',
    description: raw.description || '',
    isDefault: Boolean(raw.is_default),
    isActive: Boolean(raw.is_active ?? true),
  };
}

// Customers
export async function getCustomersApi(search?: string): Promise<CustomerModel[]> {
  const res: any = await apiClient.get('/pos/customers', {
    params: search ? { search } : undefined,
  });
  const list = res?.data?.data ?? res?.data ?? [];
  return Array.isArray(list) ? list.map(mapCustomer) : [];
}

export async function getCustomersPaginatedApi(params: {
  search?: string;
  skip: number;
  limit: number;
}): Promise<{ items: CustomerModel[]; total: number; skip: number; limit: number }> {
  const query: Record<string, any> = { skip: params.skip, limit: params.limit };
  if (params.search && params.search.trim()) query.search = params.search.trim();
  const res: any = await apiClient.get('/pos/customers', { params: query });
  const pagination = res?.pagination;
  const d = res?.data?.data ?? res?.data;
  if (Array.isArray(d)) {
    const mapped = d.map(mapCustomer);
    return {
      items: mapped,
      total: Number(pagination?.total ?? mapped.length),
      skip: Number(pagination?.skip ?? params.skip),
      limit: Number(pagination?.limit ?? params.limit),
    };
  }
  return {
    items: Array.isArray(d?.items) ? d.items.map(mapCustomer) : [],
    total: Number(d?.total ?? pagination?.total ?? 0),
    skip: Number(d?.skip ?? pagination?.skip ?? params.skip),
    limit: Number(d?.limit ?? pagination?.limit ?? params.limit),
  };
}

export async function createCustomerApi(payload: {
  branchId?: number;
  name: string;
  phone: string;
  notes?: string;
  smsOptIn?: boolean;
}): Promise<CustomerModel> {
  const res: any = await apiClient.post('/pos/customers', {
    branch_id: payload.branchId ?? null,
    name: payload.name,
    phone: payload.phone,
    notes: payload.notes || '',
    sms_opt_in: payload.smsOptIn ?? true,
  });
  return mapCustomer(res?.data?.data ?? res?.data);
}

export async function updateCustomerApi(
  customerId: number,
  payload: {
    name?: string;
    phone?: string;
    notes?: string;
    smsOptIn?: boolean;
    isActive?: boolean;
  }
): Promise<CustomerModel> {
  const res: any = await apiClient.put(`/pos/customers/${customerId}`, {
    name: payload.name,
    phone: payload.phone,
    notes: payload.notes,
    sms_opt_in: payload.smsOptIn,
    is_active: payload.isActive,
  });
  return mapCustomer(res?.data?.data ?? res?.data);
}

export async function deleteCustomerApi(customerId: number): Promise<void> {
  await apiClient.delete(`/pos/customers/${customerId}`);
}

// Staff Users
export async function getStaffUsersApi(): Promise<StaffUserModel[]> {
  const res: any = await apiClient.get('/pos/users');
  const list = res?.data?.data ?? res?.data ?? [];
  return Array.isArray(list) ? list.map(mapStaffUser) : [];
}

export async function createStaffUserApi(payload: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  role?: string;
  roleId?: number;
  branchIds?: number[];
}): Promise<StaffUserModel> {
  const res: any = await apiClient.post('/pos/users', {
    name: payload.name,
    email: payload.email,
    phone: payload.phone || null,
    password: payload.password,
    role: payload.role || 'STAFF',
    ...(payload.roleId ? { role_id: payload.roleId } : {}),
    ...(payload.branchIds ? { branch_ids: payload.branchIds } : {}),
  });
  return mapStaffUser(res?.data?.data ?? res?.data);
}

export async function updateStaffUserApi(
  userId: number,
  payload: {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
    role?: string;
    roleId?: number;
    branchIds?: number[];
    status?: 'ACTIVE' | 'SUSPENDED';
  }
): Promise<StaffUserModel> {
  const res: any = await apiClient.put(`/pos/users/${userId}`, {
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    ...(payload.password ? { password: payload.password } : {}),
    role: payload.role,
    ...(payload.roleId ? { role_id: payload.roleId } : {}),
    ...(payload.branchIds !== undefined ? { branch_ids: payload.branchIds } : {}),
    status: payload.status,
  });
  return mapStaffUser(res?.data?.data ?? res?.data);
}

// RBAC: Roles & Permissions
function mapRole(raw: any): RoleModel {
  return {
    id: Number(raw.id),
    restaurantId: raw.restaurant_id ?? null,
    name: raw.name || '',
    description: raw.description || '',
    isSystem: Boolean(raw.is_system),
    permissionAreas: Array.isArray(raw.permission_areas) ? raw.permission_areas : [],
    userCount: Number(raw.user_count || 0),
  };
}

export async function getPermissionsApi(): Promise<PermissionModel[]> {
  const res: any = await apiClient.get('/rbac/permissions');
  const list = res?.data?.data ?? res?.data ?? [];
  return Array.isArray(list)
    ? list.map((p: any) => ({
        id: Number(p.id),
        area: p.area || '',
        name: p.name || '',
        description: p.description || '',
      }))
    : [];
}

export async function getRolesApi(): Promise<RoleModel[]> {
  const res: any = await apiClient.get('/rbac/roles');
  const list = res?.data?.data ?? res?.data ?? [];
  return Array.isArray(list) ? list.map(mapRole) : [];
}

export async function createRoleApi(payload: {
  name: string;
  description?: string;
  permissionAreas: string[];
}): Promise<RoleModel> {
  const res: any = await apiClient.post('/rbac/roles', {
    name: payload.name,
    description: payload.description || '',
    permission_areas: payload.permissionAreas,
  });
  return mapRole(res?.data?.data ?? res?.data);
}

export async function updateRoleApi(
  roleId: number,
  payload: {
    name?: string;
    description?: string;
    permissionAreas?: string[];
  }
): Promise<RoleModel> {
  const res: any = await apiClient.patch(`/rbac/roles/${roleId}`, {
    ...(payload.name !== undefined ? { name: payload.name } : {}),
    ...(payload.description !== undefined ? { description: payload.description } : {}),
    ...(payload.permissionAreas !== undefined ? { permission_areas: payload.permissionAreas } : {}),
  });
  return mapRole(res?.data?.data ?? res?.data);
}

export async function deleteRoleApi(roleId: number): Promise<void> {
  await apiClient.delete(`/rbac/roles/${roleId}`);
}

export async function deleteStaffUserApi(userId: number): Promise<void> {
  await apiClient.delete(`/pos/users/${userId}`);
}

export async function bulkAssignRoleApi(payload: {
  userIds: number[];
  roleId: number;
}): Promise<{ updatedCount: number; roleId: number; roleName: string }> {
  const res: any = await apiClient.post('/pos/users/bulk-role', {
    user_ids: payload.userIds,
    role_id: payload.roleId,
  });
  const d = res?.data?.data ?? res?.data ?? {};
  return {
    updatedCount: Number(d.updated_count || 0),
    roleId: Number(d.role_id || payload.roleId),
    roleName: d.role_name || '',
  };
}

// Print Stations & Routing
export async function getPrintRoutingApi(branchId: number): Promise<PrintRoutingDataModel> {
  const res: any = await apiClient.get('/pos/print-routing', {
    params: { branchId },
  });
  const raw = res?.data?.data ?? res?.data ?? {};
  return {
    stations: Array.isArray(raw.stations) ? raw.stations.map(mapStation) : [],
    categories: Array.isArray(raw.categories)
      ? raw.categories.map((c: any) => ({
          id: Number(c.id),
          name: c.name || '',
          categoryType: c.category_type || 'BOTH',
          printStations: Array.isArray(c.print_stations) ? c.print_stations : [],
        }))
      : [],
    products: Array.isArray(raw.products)
      ? raw.products.map((p: any) => ({
          id: Number(p.id),
          name: p.name || '',
          productType: p.product_type || 'FOOD',
          categoryId: Number(p.category_id),
          categoryName: p.category_name || '',
          printStations: Array.isArray(p.print_stations) ? p.print_stations : [],
          resolvedPrintStations: Array.isArray(p.resolved_print_stations)
            ? p.resolved_print_stations
            : [],
        }))
      : [],
  };
}

export async function createPrintStationApi(payload: {
  branchId: number;
  code: string;
  name: string;
  description?: string;
}): Promise<PrintStationModel> {
  const res: any = await apiClient.post('/pos/print-stations', {
    branch_id: payload.branchId,
    code: payload.code,
    name: payload.name,
    description: payload.description || '',
  });
  return mapStation(res?.data?.data ?? res?.data);
}

export async function deletePrintStationApi(stationId: number): Promise<void> {
  await apiClient.delete(`/pos/print-stations/${stationId}`);
}

export async function assignCategoryPrintStationApi(
  categoryId: number,
  printStations: string[]
): Promise<void> {
  await apiClient.put(`/pos/print-routing/category/${categoryId}`, {
    print_stations: printStations,
  });
}

export async function assignProductPrintStationApi(
  productId: number,
  printStations: string[]
): Promise<void> {
  await apiClient.put(`/pos/print-routing/product/${productId}`, {
    print_stations: printStations,
  });
}
