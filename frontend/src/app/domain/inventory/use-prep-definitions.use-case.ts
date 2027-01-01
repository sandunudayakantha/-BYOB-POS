import { useQuery } from "@tanstack/react-query";
import {
  prepDefinitionsPaginatedQuery,
  prepDefinitionsQuery,
  type PrepDefinitionsQueryParams,
} from "@/app/data/http/inventory/prep-definitions.query";
import type { KitchenPrepDefinitionModel } from "@/app/models/inventory.model";

export function usePrepDefinitionsUseCase(params: PrepDefinitionsQueryParams) {
  const isPaginated = typeof params.limit === "number";
  const query = useQuery<{ items: KitchenPrepDefinitionModel[]; total: number; skip: number; limit: number }, Error>({
    queryKey: [
      "inventory",
      "preps",
      "definitions",
      params.branchId,
      params.rawItemId ?? null,
      params.search ?? "",
      params.skip ?? 0,
      params.limit ?? "ALL",
    ],
    queryFn: async () => {
      if (isPaginated) {
        return prepDefinitionsPaginatedQuery({
          ...params,
          skip: params.skip ?? 0,
          limit: params.limit!,
        });
      }
      const items = await prepDefinitionsQuery(params);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
    enabled: Boolean(params.branchId && params.branchId > 0),
  });

  return {
    prepDefinitions: query.data?.items || [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
