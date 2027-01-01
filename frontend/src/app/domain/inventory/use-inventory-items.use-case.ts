import { useQuery } from "@tanstack/react-query";
import {
  inventoryItemsPaginatedQuery,
  inventoryItemsQuery,
  type InventoryItemsQueryParams,
  type PaginatedResult,
} from "@/app/data/http/inventory/inventory-items.query";
import type { InventoryItemModel } from "@/app/models/inventory.model";

export function useInventoryItemsUseCase(params: InventoryItemsQueryParams) {
  const isPaginated = typeof params.limit === "number";
  const query = useQuery<PaginatedResult<InventoryItemModel>, Error>({
    queryKey: [
      "inventory",
      "items",
      params.branchId,
      params.itemType ?? "ALL",
      params.search ?? "",
      Boolean(params.excludePrepared),
      params.skip ?? 0,
      params.limit ?? "ALL",
    ],
    queryFn: async () => {
      if (isPaginated) {
        return inventoryItemsPaginatedQuery({
          ...params,
          skip: params.skip ?? 0,
          limit: params.limit!,
        });
      }
      const items = await inventoryItemsQuery(params);
      return { items, total: items.length, skip: 0, limit: items.length };
    },
    enabled: Boolean(params.branchId && params.branchId > 0),
  });

  return {
    items: query.data?.items || [],
    total: query.data?.total ?? 0,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
