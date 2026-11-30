import { apiClient } from '@/app/core/http/api-client';
import type {
  CustomerModel,
  PrintRoutingDataModel,
  PrintStationModel,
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
  role: 'RESTAURANT_OWNER' | 'BRANCH_MANAGER' | 'STAFF';
}): Promise<StaffUserModel> {
  const res: any = await apiClient.post('/pos/users', {
    name: payload.name,
    email: payload.email,
    phone: payload.phone || null,
    password: payload.password,
    role: payload.role,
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
    role?: 'RESTAURANT_OWNER' | 'BRANCH_MANAGER' | 'STAFF';
    status?: 'ACTIVE' | 'SUSPENDED';
  }
): Promise<StaffUserModel> {
  const res: any = await apiClient.put(`/pos/users/${userId}`, {
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    ...(payload.password ? { password: payload.password } : {}),
    role: payload.role,
    status: payload.status,
  });
  return mapStaffUser(res?.data?.data ?? res?.data);
}

export async function deleteStaffUserApi(userId: number): Promise<void> {
  await apiClient.delete(`/pos/users/${userId}`);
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
