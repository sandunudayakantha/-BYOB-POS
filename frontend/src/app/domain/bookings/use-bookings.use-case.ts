import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createBookingApi,
  createSpaceApi,
  createSpaceOptionApi,
  deleteSpaceApi,
  deleteSpaceOptionApi,
  getAvailabilityApi,
  listBookingsApi,
  listBookingsPaginatedApi,
  listSpaceOptionsApi,
  listSpacesApi,
  updateBookingApi,
  updateSpaceApi,
} from '@/app/data/http/bookings/bookings.api';
import type { BookingStatus } from '@/app/models/booking.model';

export function useVenueSpacesUseCase(params?: {
  branchId?: number;
  includeInactive?: boolean;
}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['venueSpaces', params?.branchId ?? 'ALL', params?.includeInactive ?? true],
    queryFn: () =>
      listSpacesApi({
        branchId: params?.branchId,
        includeInactive: params?.includeInactive ?? true,
      }),
  });

  const createMutation = useMutation({
    mutationFn: createSpaceApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['venueSpaces'] });
      qc.invalidateQueries({ queryKey: ['venueAvailability'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      spaceId,
      payload,
    }: {
      spaceId: number;
      payload: Parameters<typeof updateSpaceApi>[1];
    }) => updateSpaceApi(spaceId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['venueSpaces'] });
      qc.invalidateQueries({ queryKey: ['venueAvailability'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSpaceApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['venueSpaces'] });
      qc.invalidateQueries({ queryKey: ['venueAvailability'] });
    },
  });

  return {
    spaces: query.data || [],
    isLoading: query.isLoading,
    createSpace: createMutation.mutateAsync,
    updateSpace: updateMutation.mutateAsync,
    deleteSpace: deleteMutation.mutateAsync,
    isSavingSpace: createMutation.isPending || updateMutation.isPending,
  };
}

export function useSpaceAvailabilityUseCase(params: {
  bookingDate: string;
  startTime?: string;
  endTime?: string;
  branchId?: number;
  condition?: string;
  feature?: string;
  minCapacity?: number;
}) {
  const query = useQuery({
    queryKey: ['venueAvailability', params],
    queryFn: () => getAvailabilityApi(params),
    enabled: Boolean(params.bookingDate),
  });

  return {
    availability: query.data || [],
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useBookingsUseCase(params?: {
  branchId?: number;
  bookingDate?: string;
  status?: string;
  search?: string;
  skip?: number;
  limit?: number;
}) {
  const qc = useQueryClient();
  const isPaginated = typeof params?.limit === 'number';
  const query = useQuery({
    queryKey: ['venueBookings', params],
    queryFn: async () => {
      if (isPaginated && params) {
        return listBookingsPaginatedApi({
          ...params,
          skip: params.skip ?? 0,
          limit: params.limit!,
        });
      }
      const items = await listBookingsApi(params);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
  });

  const createMutation = useMutation({
    mutationFn: createBookingApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['venueBookings'] });
      qc.invalidateQueries({ queryKey: ['venueAvailability'] });
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      bookingId,
      payload,
    }: {
      bookingId: number;
      payload: Parameters<typeof updateBookingApi>[1];
    }) => updateBookingApi(bookingId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['venueBookings'] });
      qc.invalidateQueries({ queryKey: ['venueAvailability'] });
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
    },
  });

  const updateStatus = (bookingId: number, status: BookingStatus) =>
    updateMutation.mutateAsync({ bookingId, payload: { status } });

  return {
    bookings: query.data?.items || [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    createBooking: createMutation.mutateAsync,
    updateBooking: updateMutation.mutateAsync,
    updateStatus,
    isSavingBooking: createMutation.isPending || updateMutation.isPending,
  };
}

export function useSpaceOptionsUseCase() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['venueSpaceOptions'],
    queryFn: () => listSpaceOptionsApi(),
  });

  const createMutation = useMutation({
    mutationFn: createSpaceOptionApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venueSpaceOptions'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSpaceOptionApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['venueSpaceOptions'] }),
  });

  const all = query.data || [];
  return {
    conditions: all.filter((o) => o.optionType === 'CONDITION'),
    functionsList: all.filter((o) => o.optionType === 'FUNCTION'),
    isLoading: query.isLoading,
    createOption: createMutation.mutateAsync,
    deleteOption: deleteMutation.mutateAsync,
    isSavingOption: createMutation.isPending,
  };
}
