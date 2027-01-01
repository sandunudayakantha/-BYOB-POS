import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignCategoryPrintStationApi,
  assignProductPrintStationApi,
  bulkAssignRoleApi,
  createCustomerApi,
  createPrintStationApi,
  createRoleApi,
  createStaffUserApi,
  deleteCustomerApi,
  deletePrintStationApi,
  deleteRoleApi,
  deleteStaffUserApi,
  getCustomersApi,
  getCustomersPaginatedApi,
  getPermissionsApi,
  getPrintRoutingApi,
  getRolesApi,
  getStaffUsersApi,
  updateCustomerApi,
  updateRoleApi,
  updateStaffUserApi,
} from '@/app/data/http/pos/pos.api';

export function useCustomersUseCase(
  search?: string,
  pagination?: { skip?: number; limit?: number }
) {
  const qc = useQueryClient();
  const isPaginated = typeof pagination?.limit === 'number';
  const query = useQuery({
    queryKey: ['posCustomers', search || '', pagination?.skip ?? 0, pagination?.limit ?? 'ALL'],
    queryFn: async () => {
      if (isPaginated && pagination) {
        return getCustomersPaginatedApi({
          search,
          skip: pagination.skip ?? 0,
          limit: pagination.limit!,
        });
      }
      const items = await getCustomersApi(search);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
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
    customers: query.data?.items || [],
    total: query.data?.total ?? 0,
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

  const bulkAssignMutation = useMutation({
    mutationFn: bulkAssignRoleApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['posStaffUsers'] });
      qc.invalidateQueries({ queryKey: ['rbacRoles'] });
    },
  });

  return {
    users: query.data || [],
    isLoading: query.isLoading,
    createUser: createMutation.mutateAsync,
    updateUser: updateMutation.mutateAsync,
    deleteUser: deleteMutation.mutateAsync,
    bulkAssignRole: bulkAssignMutation.mutateAsync,
    isBulkAssigning: bulkAssignMutation.isPending,
    isSaving: createMutation.isPending || updateMutation.isPending,
  };
}

export function useRolesAndPermissionsUseCase() {
  const qc = useQueryClient();
  const permsQuery = useQuery({
    queryKey: ['rbacPermissions'],
    queryFn: getPermissionsApi,
  });
  const rolesQuery = useQuery({
    queryKey: ['rbacRoles'],
    queryFn: getRolesApi,
  });

  const createRoleMutation = useMutation({
    mutationFn: createRoleApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rbacRoles'] }),
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateRoleApi>[1] }) =>
      updateRoleApi(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rbacRoles'] });
      qc.invalidateQueries({ queryKey: ['posStaffUsers'] });
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: deleteRoleApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rbacRoles'] }),
  });

  return {
    permissions: permsQuery.data || [],
    roles: rolesQuery.data || [],
    isLoading: permsQuery.isLoading || rolesQuery.isLoading,
    createRole: createRoleMutation.mutateAsync,
    updateRole: updateRoleMutation.mutateAsync,
    deleteRole: deleteRoleMutation.mutateAsync,
    isSavingRole: createRoleMutation.isPending || updateRoleMutation.isPending,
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
