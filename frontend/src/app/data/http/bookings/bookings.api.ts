import { apiClient } from '@/app/core/http/api-client';
import type {
  AdvancePaymentMethod,
  BookingStatus,
  RoomCondition,
  SpaceAvailabilityModel,
  SpaceOptionType,
  VenueBookingModel,
  VenueSpaceModel,
  VenueSpaceOptionModel,
  VenueSpaceType,
} from '@/app/models/booking.model';

function unwrap<T = any>(res: any): T {
  return (res?.data?.data ?? res?.data ?? res) as T;
}

function mapSpace(raw: any): VenueSpaceModel {
  return {
    id: Number(raw?.id || 0),
    restaurantId: Number(raw?.restaurant_id || 0),
    branchId: Number(raw?.branch_id || 0),
    parentId: raw?.parent_id ?? null,
    parentName: raw?.parent_name ?? null,
    breadcrumb: raw?.breadcrumb ?? raw?.name ?? '',
    name: raw?.name || '',
    spaceType: (raw?.space_type || 'VIP_ROOM') as VenueSpaceType,
    capacity: Number(raw?.capacity || 0),
    condition: (raw?.condition || 'AC') as RoomCondition,
    features: Array.isArray(raw?.features) ? raw.features : [],
    images: Array.isArray(raw?.images) ? raw.images : [],
    minimumSpend: Number(raw?.minimum_spend || 0),
    description: raw?.description || '',
    isActive: Boolean(raw?.is_active ?? true),
  };
}

function mapBooking(raw: any): VenueBookingModel {
  return {
    id: Number(raw?.id || 0),
    bookingCode: raw?.booking_code || '',
    restaurantId: Number(raw?.restaurant_id || 0),
    branchId: Number(raw?.branch_id || 0),
    spaceId: Number(raw?.space_id || 0),
    spaceName: raw?.space_name || '',
    spaceType: (raw?.space_type || 'VIP_ROOM') as VenueSpaceType,
    spaceCapacity: Number(raw?.space_capacity || 0),
    spaceCondition: (raw?.space_condition || 'AC') as RoomCondition,
    spaceFeatures: Array.isArray(raw?.space_features) ? raw.space_features : [],
    customerId: raw?.customer_id ?? null,
    customerName: raw?.customer_name || '',
    customerPhone: raw?.customer_phone || '',
    guestCount: Number(raw?.guest_count || 0),
    bookingDate: raw?.booking_date || '',
    startTime: raw?.start_time || '',
    endTime: raw?.end_time || '',
    status: (raw?.status || 'CONFIRMED') as BookingStatus,
    advancePaid: Number(raw?.advance_paid || 0),
    advancePaymentMethod: (raw?.advance_payment_method ?? null) as AdvancePaymentMethod | null,
    notes: raw?.notes || '',
    createdByName: raw?.created_by_name ?? null,
    createdAt: raw?.created_at || '',
  };
}

export async function listSpacesApi(params?: {
  branchId?: number;
  spaceType?: string;
  condition?: string;
  minCapacity?: number;
  feature?: string;
  includeInactive?: boolean;
}): Promise<VenueSpaceModel[]> {
  const res = await apiClient.get('/bookings/spaces', { params });
  const data = unwrap<any[]>(res);
  return Array.isArray(data) ? data.map(mapSpace) : [];
}

export async function createSpaceApi(payload: {
  branchId: number;
  parentId?: number | null;
  name: string;
  spaceType: VenueSpaceType;
  capacity: number;
  condition: RoomCondition;
  features: string[];
  images?: string[];
  minimumSpend: number;
  description: string;
  isActive?: boolean;
}): Promise<VenueSpaceModel> {
  const res = await apiClient.post('/bookings/spaces', {
    branch_id: payload.branchId,
    parent_id: payload.parentId ?? null,
    name: payload.name,
    space_type: payload.spaceType,
    capacity: payload.capacity,
    condition: payload.condition,
    features: payload.features,
    images: payload.images ?? [],
    minimum_spend: payload.minimumSpend,
    description: payload.description,
    is_active: payload.isActive ?? true,
  });
  return mapSpace(unwrap(res));
}

export async function updateSpaceApi(
  spaceId: number,
  payload: Partial<{
    parentId: number | null;
    name: string;
    spaceType: VenueSpaceType;
    capacity: number;
    condition: RoomCondition;
    features: string[];
    images: string[];
    minimumSpend: number;
    description: string;
    isActive: boolean;
  }>,
): Promise<VenueSpaceModel> {
  const body: Record<string, any> = {};
  if (payload.parentId !== undefined) body.parent_id = payload.parentId;
  if (payload.name !== undefined) body.name = payload.name;
  if (payload.spaceType !== undefined) body.space_type = payload.spaceType;
  if (payload.capacity !== undefined) body.capacity = payload.capacity;
  if (payload.condition !== undefined) body.condition = payload.condition;
  if (payload.features !== undefined) body.features = payload.features;
  if (payload.images !== undefined) body.images = payload.images;
  if (payload.minimumSpend !== undefined) body.minimum_spend = payload.minimumSpend;
  if (payload.description !== undefined) body.description = payload.description;
  if (payload.isActive !== undefined) body.is_active = payload.isActive;
  const res = await apiClient.patch(`/bookings/spaces/${spaceId}`, body);
  return mapSpace(unwrap(res));
}

export async function deleteSpaceApi(spaceId: number): Promise<void> {
  await apiClient.delete(`/bookings/spaces/${spaceId}`);
}

export async function getAvailabilityApi(params: {
  bookingDate: string;
  startTime?: string;
  endTime?: string;
  branchId?: number;
  spaceType?: string;
  condition?: string;
  minCapacity?: number;
  feature?: string;
}): Promise<SpaceAvailabilityModel[]> {
  const res = await apiClient.get('/bookings/availability', { params });
  const data = unwrap<any[]>(res);
  if (!Array.isArray(data)) return [];
  return data.map((row) => ({
    space: mapSpace(row?.space),
    isAvailable: Boolean(row?.is_available),
    conflictingBookings: Array.isArray(row?.conflicting_bookings)
      ? row.conflicting_bookings.map(mapBooking)
      : [],
  }));
}

export async function listBookingsApi(params?: {
  branchId?: number;
  spaceId?: number;
  bookingDate?: string;
  status?: string;
  search?: string;
}): Promise<VenueBookingModel[]> {
  const res = await apiClient.get('/bookings', { params });
  const data = unwrap<any[]>(res);
  return Array.isArray(data) ? data.map(mapBooking) : [];
}

export async function listBookingsPaginatedApi(params: {
  branchId?: number;
  spaceId?: number;
  bookingDate?: string;
  status?: string;
  search?: string;
  skip: number;
  limit: number;
}): Promise<{ items: VenueBookingModel[]; total: number; skip: number; limit: number }> {
  const res: any = await apiClient.get('/bookings', { params });
  const pagination = res?.pagination;
  const d = unwrap<any>(res);
  if (Array.isArray(d)) {
    const mapped = d.map(mapBooking);
    return {
      items: mapped,
      total: Number(pagination?.total ?? mapped.length),
      skip: Number(pagination?.skip ?? params.skip),
      limit: Number(pagination?.limit ?? params.limit),
    };
  }
  return {
    items: Array.isArray(d?.items) ? d.items.map(mapBooking) : [],
    total: Number(d?.total ?? pagination?.total ?? 0),
    skip: Number(d?.skip ?? pagination?.skip ?? params.skip),
    limit: Number(d?.limit ?? pagination?.limit ?? params.limit),
  };
}

export async function createBookingApi(payload: {
  branchId: number;
  spaceId: number;
  customerName: string;
  customerPhone: string;
  guestCount: number;
  bookingDate: string;
  startTime: string;
  endTime: string;
  advancePaid: number;
  advancePaymentMethod: AdvancePaymentMethod;
  notes: string;
}): Promise<VenueBookingModel> {
  const res = await apiClient.post('/bookings', {
    branch_id: payload.branchId,
    space_id: payload.spaceId,
    customer_name: payload.customerName,
    customer_phone: payload.customerPhone,
    guest_count: payload.guestCount,
    booking_date: payload.bookingDate,
    start_time: payload.startTime,
    end_time: payload.endTime,
    advance_paid: payload.advancePaid,
    advance_payment_method: payload.advancePaymentMethod,
    notes: payload.notes,
  });
  return mapBooking(unwrap(res));
}

export async function updateBookingApi(
  bookingId: number,
  payload: Partial<{
    status: BookingStatus;
    advancePaid: number;
    advancePaymentMethod: AdvancePaymentMethod;
    notes: string;
    bookingDate: string;
    startTime: string;
    endTime: string;
    spaceId: number;
    guestCount: number;
  }>,
): Promise<VenueBookingModel> {
  const body: Record<string, any> = {};
  if (payload.status !== undefined) body.status = payload.status;
  if (payload.advancePaid !== undefined) body.advance_paid = payload.advancePaid;
  if (payload.advancePaymentMethod !== undefined) {
    body.advance_payment_method = payload.advancePaymentMethod;
  }
  if (payload.notes !== undefined) body.notes = payload.notes;
  if (payload.bookingDate !== undefined) body.booking_date = payload.bookingDate;
  if (payload.startTime !== undefined) body.start_time = payload.startTime;
  if (payload.endTime !== undefined) body.end_time = payload.endTime;
  if (payload.spaceId !== undefined) body.space_id = payload.spaceId;
  if (payload.guestCount !== undefined) body.guest_count = payload.guestCount;
  const res = await apiClient.patch(`/bookings/${bookingId}`, body);
  return mapBooking(unwrap(res));
}

function mapOption(raw: any): VenueSpaceOptionModel {
  return {
    id: Number(raw?.id || 0),
    restaurantId: Number(raw?.restaurant_id || 0),
    optionType: (raw?.option_type || 'FUNCTION') as SpaceOptionType,
    name: raw?.name || '',
    isActive: Boolean(raw?.is_active ?? true),
  };
}

export async function listSpaceOptionsApi(
  optionType?: SpaceOptionType,
): Promise<VenueSpaceOptionModel[]> {
  const res = await apiClient.get('/bookings/options', {
    params: optionType ? { optionType } : undefined,
  });
  const data = unwrap<any[]>(res);
  return Array.isArray(data) ? data.map(mapOption) : [];
}

export async function createSpaceOptionApi(payload: {
  optionType: SpaceOptionType;
  name: string;
}): Promise<VenueSpaceOptionModel> {
  const res = await apiClient.post('/bookings/options', {
    option_type: payload.optionType,
    name: payload.name,
  });
  return mapOption(unwrap(res));
}

export async function deleteSpaceOptionApi(optionId: number): Promise<void> {
  await apiClient.delete(`/bookings/options/${optionId}`);
}
