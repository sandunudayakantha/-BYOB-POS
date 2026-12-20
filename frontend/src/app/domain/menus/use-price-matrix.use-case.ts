import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  priceMatrixQuery,
  createMatrixMenuCommand,
  upsertMatrixMenuItemCommand,
  adjustMatrixMenuPricesCommand,
  fillMatrixMissingItemsCommand,
  removeMatrixMenuItemCommand,
  type PriceMatrixQueryParams,
} from "@/app/data/http/menus/price-matrix.query";

export function usePriceMatrixQuery(params: PriceMatrixQueryParams) {
  return useQuery({
    queryKey: [
      "priceMatrix",
      params.branchId,
      params.page,
      params.categoryId,
      params.search,
    ],
    queryFn: () => priceMatrixQuery(params),
    enabled: Boolean(params.branchId),
  });
}

export function usePriceMatrixMutations(branchId: string | number) {
  const queryClient = useQueryClient();

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["priceMatrix"] });
    queryClient.invalidateQueries({ queryKey: ["ownerMenus"] });
  };

  const createMenuMutation = useMutation({
    mutationFn: (data: any) => createMatrixMenuCommand(data, branchId),
    onSuccess: invalidate,
  });

  const updatePriceMutation = useMutation({
    mutationFn: (params: {
      menuItemId?: string | number | null;
      menuId: string | number;
      productId: string | number;
      price: number;
    }) => upsertMatrixMenuItemCommand(params),
    onSuccess: invalidate,
  });

  const adjustPriceMutation = useMutation({
    mutationFn: (params: {
      menuId: string | number;
      percentage: number;
      sourceMode: string;
    }) => adjustMatrixMenuPricesCommand(params),
    onSuccess: invalidate,
  });

  const fillMissingMutation = useMutation({
    mutationFn: (params: {
      menuId: string | number;
      percentage: number;
      overwriteExisting: boolean;
    }) => fillMatrixMissingItemsCommand(params),
    onSuccess: invalidate,
  });

  const removeProductMutation = useMutation({
    mutationFn: (menuItemId: string | number) => removeMatrixMenuItemCommand(menuItemId),
    onSuccess: invalidate,
  });

  return {
    createMenuMutation,
    updatePriceMutation,
    adjustPriceMutation,
    fillMissingMutation,
    removeProductMutation,
  };
}
