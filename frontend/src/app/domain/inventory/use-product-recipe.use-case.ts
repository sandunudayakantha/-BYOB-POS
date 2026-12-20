import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  productRecipeQuery,
  saveProductRecipeCommand,
} from "@/app/data/http/inventory/product-recipe.query";

export function useProductRecipeUseCase(
  productId: string | number | undefined,
  enabled = true
) {
  return useQuery({
    queryKey: ["productRecipe", productId],
    queryFn: () => productRecipeQuery(productId!),
    enabled: Boolean(productId) && enabled,
  });
}

export function useSaveProductRecipeUseCase(productId: string | number | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: any) => saveProductRecipeCommand(productId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["productRecipe", productId] });
    },
  });
}
