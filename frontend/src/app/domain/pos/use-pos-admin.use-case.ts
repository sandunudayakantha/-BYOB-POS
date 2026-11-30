import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignCategoryPrintStationApi,
  assignProductPrintStationApi,
  createCustomerApi,
  createPrintStationApi,
  createStaffUserApi,
  deleteCustomerApi,
  deletePrintStationApi,
  deleteStaffUserApi,
  getCustomersApi,
  getPrintRoutingApi,
  getStaffUsersApi,
  updateCustomerApi,
  updateStaffUserApi,
} from '@/app/data/http/pos/pos.api';

export function useCustomersUseCase(search?: string) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['posCustomers', search || ''],
    queryFn: () => getCustomersApi(search),
  });

  const createMutation = useMutation({
    mutationFn: createCustomerApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posCustomers'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateCustomerApi>[1] }) =>
      updateCustomerApi(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posCustomers'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCustomerApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posCustomers'] }),
  });

  return {
    customers: query.data || [],
    isLoading: query.isLoading,
    createCustomer: createMutation.mutateAsync,
    updateCustomer: updateMutation.mutateAsync,
    deleteCustomer: deleteMutation.mutateAsync,
    isSaving: createMutation.isPending || updateMutation.isPending,
  };
}

export function useStaffUsersUseCase() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['posStaffUsers'],
    queryFn: getStaffUsersApi,
  });

  const createMutation = useMutation({
    mutationFn: createStaffUserApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posStaffUsers'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateStaffUserApi>[1] }) =>
      updateStaffUserApi(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posStaffUsers'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteStaffUserApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posStaffUsers'] }),
  });

  return {
    users: query.data || [],
    isLoading: query.isLoading,
    createUser: createMutation.mutateAsync,
    updateUser: updateMutation.mutateAsync,
    deleteUser: deleteMutation.mutateAsync,
    isSaving: createMutation.isPending || updateMutation.isPending,
  };
}

export function usePrintRoutingUseCase(branchId: number) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['posPrintRouting', branchId],
    queryFn: () => getPrintRoutingApi(branchId),
    enabled: branchId > 0,
  });

  const createStationMutation = useMutation({
    mutationFn: createPrintStationApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posPrintRouting', branchId] }),
  });

  const deleteStationMutation = useMutation({
    mutationFn: deletePrintStationApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posPrintRouting', branchId] }),
  });

  const assignCategoryMutation = useMutation({
    mutationFn: ({ categoryId, printStations }: { categoryId: number; printStations: string[] }) =>
      assignCategoryPrintStationApi(categoryId, printStations),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posPrintRouting', branchId] }),
  });

  const assignProductMutation = useMutation({
    mutationFn: ({ productId, printStations }: { productId: number; printStations: string[] }) =>
      assignProductPrintStationApi(productId, printStations),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['posPrintRouting', branchId] }),
  });

  return {
    stations: query.data?.stations || [],
    categories: query.data?.categories || [],
    products: query.data?.products || [],
    isLoading: query.isLoading,
    createStation: createStationMutation.mutateAsync,
    deleteStation: deleteStationMutation.mutateAsync,
    assignCategoryStation: assignCategoryMutation.mutateAsync,
    assignProductStation: assignProductMutation.mutateAsync,
    isCreatingStation: createStationMutation.isPending,
  };
}
