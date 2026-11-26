import { apiClient } from "@/app/core/http/api-client";

export interface PriceMatrixQueryParams {
  branchId: string | number;
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
}

export async function priceMatrixQuery(params: PriceMatrixQueryParams): Promise<any> {
  return apiClient.get("/menus/price-matrix", { params });
}

export async function createMatrixMenuCommand(data: any, branchId: string | number) {
  return apiClient.post("/menus", { ...data, branchId });
}

export async function upsertMatrixMenuItemCommand(params: {
  menuItemId?: string | number | null;
  menuId: string | number;
  productId: string | number;
  price: number;
}) {
  if (params.menuItemId) {
    return apiClient.put(`/menu-items/${parseInt(String(params.menuItemId), 10)}`, {
      price: params.price,
    });
  }
  return apiClient.post("/menu-items", {
    menuId: parseInt(String(params.menuId), 10),
    productId: parseInt(String(params.productId), 10),
    price: params.price,
  });
}

export async function adjustMatrixMenuPricesCommand(params: {
  menuId: string | number;
  percentage: number;
  sourceMode: string;
}) {
  return apiClient.post(`/menus/${params.menuId}/adjust-prices`, {
    percentage: params.percentage,
    sourceMode: params.sourceMode,
  });
}

export async function fillMatrixMissingItemsCommand(params: {
  menuId: string | number;
  percentage: number;
  overwriteExisting: boolean;
}) {
  return apiClient.post(`/menus/${params.menuId}/fill-missing`, {
    percentage: params.percentage,
    overwriteExisting: params.overwriteExisting,
  });
}

export async function removeMatrixMenuItemCommand(menuItemId: string | number) {
  return apiClient.delete(`/menu-items/${menuItemId}`);
}
