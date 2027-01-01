import { useQuery } from "@tanstack/react-query";
import {
  itemBatchesPaginatedQuery,
  itemBatchesQuery,
  type ItemBatchesQueryParams,
} from "@/app/data/http/inventory/item-batches.query";
import type { RawInventoryBatchModel } from "@/app/models/inventory.model";

export function useItemBatchesUseCase(params: ItemBatchesQueryParams) {
  const isPaginated = typeof params.limit === "number";
  const query = useQuery<{ items: RawInventoryBatchModel[]; total: number; skip: number; limit: number }, Error>({
    queryKey: ["inventory", "batches", params.itemId, params.skip ?? 0, params.limit ?? "ALL"],
    queryFn: async () => {
      if (isPaginated) {
        return itemBatchesPaginatedQuery({
          ...params,
          skip: params.skip ?? 0,
          limit: params.limit!,
        });
      }
      const items = await itemBatchesQuery(params);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
    enabled: Boolean(params.itemId),
  });

  return {
    batches: query.data?.items || [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
