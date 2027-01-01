import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createFinanceCategoryApi,
  createFinanceEntryApi,
  deleteFinanceCategoryApi,
  deleteFinanceEntryApi,
  getFinanceCategoriesApi,
  getFinanceEntriesApi,
  getFinanceEntriesPaginatedApi,
  getProfitReportApi,
  settleFinanceEntryApi,
  updateFinanceEntryApi,
  type FinanceEntriesFilter,
  type FinanceEntryInput,
} from '@/app/data/http/finance/finance.api';
import type { FinanceEntryType } from '@/app/models/finance.model';

export function useFinanceCategoriesUseCase(entryType?: FinanceEntryType) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['financeCategories', entryType || 'ALL'],
    queryFn: () => getFinanceCategoriesApi(entryType),
  });

  const createMutation = useMutation({
    mutationFn: createFinanceCategoryApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['financeCategories'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteFinanceCategoryApi,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['financeCategories'] }),
  });

  return {
    categories: query.data || [],
    isLoading: query.isLoading,
    createCategory: createMutation.mutateAsync,
    deleteCategory: deleteMutation.mutateAsync,
    isSavingCategory: createMutation.isPending,
  };
}

export function useFinanceEntriesUseCase(
  filters: FinanceEntriesFilter & { skip?: number; limit?: number }
) {
  const qc = useQueryClient();
  const isPaginated = typeof filters.limit === 'number';
  const query = useQuery({
    queryKey: ['financeEntries', filters],
    queryFn: async () => {
      if (isPaginated) {
        return getFinanceEntriesPaginatedApi({
          ...filters,
          skip: filters.skip ?? 0,
          limit: filters.limit!,
        });
      }
      const items = await getFinanceEntriesApi(filters);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
  });

  const createMutation = useMutation({
    mutationFn: createFinanceEntryApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
      qc.invalidateQueries({ queryKey: ['profitReport'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<FinanceEntryInput> }) =>
      updateFinanceEntryApi(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
      qc.invalidateQueries({ queryKey: ['profitReport'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteFinanceEntryApi,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
      qc.invalidateQueries({ queryKey: ['profitReport'] });
    },
  });

  const settleMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Parameters<typeof settleFinanceEntryApi>[1];
    }) => settleFinanceEntryApi(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['financeEntries'] });
      qc.invalidateQueries({ queryKey: ['profitReport'] });
    },
  });

  return {
    entries: query.data?.items || [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    createEntry: createMutation.mutateAsync,
    updateEntry: updateMutation.mutateAsync,
    settleEntry: settleMutation.mutateAsync,
    deleteEntry: deleteMutation.mutateAsync,
    isSaving: createMutation.isPending || updateMutation.isPending || settleMutation.isPending,
  };
}

export function useProfitReportUseCase(params: {
  branchId?: number | null;
  dateFrom?: string;
  dateTo?: string;
}) {
  const query = useQuery({
    queryKey: ['profitReport', params.branchId ?? 'ALL', params.dateFrom || '', params.dateTo || ''],
    queryFn: () => getProfitReportApi(params),
  });

  return {
    report: query.data,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
