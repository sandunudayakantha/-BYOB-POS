import { apiClient } from "@/app/core/http/api-client";

export async function productRecipeQuery(productId: string | number): Promise<any[]> {
  const res = await apiClient.get(`/inventory/recipes/products/${productId}`);
  return (res as any)?.data ?? [];
}

export async function saveProductRecipeCommand(
  productId: string | number,
  payload: any
): Promise<any> {
  return apiClient.post(`/inventory/recipes/products/${productId}`, payload);
}
