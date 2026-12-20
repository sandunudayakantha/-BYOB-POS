import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bulkAssignRosterApi,
  copyWeekRosterApi,
  createHolidayTypeApi,
  createShiftApi,
  deleteHolidayTypeApi,
  deleteRosterEntryApi,
  deleteShiftApi,
  getLeaveBalancesApi,
  listHolidayTypesApi,
  listRolePoliciesApi,
  listRosterApi,
  listShiftsApi,
  updateShiftApi,
  upsertRolePolicyApi,
  upsertRosterEntryApi,
} from '@/app/data/http/hrm/hrm.api';

export function useHrmConfigUseCase() {
  const qc = useQueryClient();

  const shiftsQuery = useQuery({ queryKey: ['hrmShifts'], queryFn: listShiftsApi });
  const holidaysQuery = useQuery({ queryKey: ['hrmHolidayTypes'], queryFn: listHolidayTypesApi });
  const policiesQuery = useQuery({ queryKey: ['hrmRolePolicies'], queryFn: listRolePoliciesApi });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['hrmShifts'] });
    qc.invalidateQueries({ queryKey: ['hrmHolidayTypes'] });
    qc.invalidateQueries({ queryKey: ['hrmRolePolicies'] });
    qc.invalidateQueries({ queryKey: ['hrmLeaveBalances'] });
  };

  const createShiftMutation = useMutation({ mutationFn: createShiftApi, onSuccess: invalidateAll });
  const updateShiftMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateShiftApi>[1] }) =>
      updateShiftApi(id, payload),
    onSuccess: invalidateAll,
  });
  const deleteShiftMutation = useMutation({ mutationFn: deleteShiftApi, onSuccess: invalidateAll });

  const createHolidayMutation = useMutation({
    mutationFn: createHolidayTypeApi,
    onSuccess: invalidateAll,
  });
  const deleteHolidayMutation = useMutation({
    mutationFn: deleteHolidayTypeApi,
    onSuccess: invalidateAll,
  });

  const upsertPolicyMutation = useMutation({
    mutationFn: upsertRolePolicyApi,
    onSuccess: invalidateAll,
  });

  return {
    shifts: shiftsQuery.data || [],
    holidayTypes: holidaysQuery.data || [],
    rolePolicies: policiesQuery.data || [],
    isLoadingConfig:
      shiftsQuery.isLoading || holidaysQuery.isLoading || policiesQuery.isLoading,
    createShift: createShiftMutation.mutateAsync,
    updateShift: updateShiftMutation.mutateAsync,
    deleteShift: deleteShiftMutation.mutateAsync,
    createHolidayType: createHolidayMutation.mutateAsync,
    deleteHolidayType: deleteHolidayMutation.mutateAsync,
    upsertRolePolicy: upsertPolicyMutation.mutateAsync,
    isSavingConfig:
      createShiftMutation.isPending ||
      updateShiftMutation.isPending ||
      createHolidayMutation.isPending ||
      upsertPolicyMutation.isPending,
  };
}

export function useHrmRosterUseCase(startDate: string, endDate: string) {
  const qc = useQueryClient();

  const rosterQuery = useQuery({
    queryKey: ['hrmRoster', startDate, endDate],
    queryFn: () => listRosterApi({ startDate, endDate }),
    enabled: Boolean(startDate && endDate),
  });

  const balancesQuery = useQuery({
    queryKey: ['hrmLeaveBalances', startDate],
    queryFn: () => getLeaveBalancesApi(startDate),
    enabled: Boolean(startDate),
  });

  const invalidateRoster = () => {
    qc.invalidateQueries({ queryKey: ['hrmRoster'] });
    qc.invalidateQueries({ queryKey: ['hrmLeaveBalances'] });
  };

  const upsertMutation = useMutation({ mutationFn: upsertRosterEntryApi, onSuccess: invalidateRoster });
  const bulkMutation = useMutation({ mutationFn: bulkAssignRosterApi, onSuccess: invalidateRoster });
  const copyWeekMutation = useMutation({ mutationFn: copyWeekRosterApi, onSuccess: invalidateRoster });
  const deleteMutation = useMutation({ mutationFn: deleteRosterEntryApi, onSuccess: invalidateRoster });

  return {
    roster: rosterQuery.data || [],
    leaveBalances: balancesQuery.data || [],
    isLoadingRoster: rosterQuery.isLoading || balancesQuery.isLoading,
    upsertRoster: upsertMutation.mutateAsync,
    bulkAssignRoster: bulkMutation.mutateAsync,
    copyWeekRoster: copyWeekMutation.mutateAsync,
    deleteRosterEntry: deleteMutation.mutateAsync,
    isSavingRoster:
      upsertMutation.isPending || bulkMutation.isPending || copyWeekMutation.isPending,
  };
}
