import { apiClient } from "@/app/core/http/api-client";
import {
  mapInventoryItemDtoToModel,
  type InventoryItemDto,
} from "./inventory.dto";
import type { ApiResponseEnvelope } from "../dto/api-response.dto";
import type { InventoryItemModel } from "@/app/models/inventory.model";

export interface InventoryItemsQueryParams {
  branchId: number;
  itemType?: string;
  search?: string;
  excludePrepared?: boolean;
  skip?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  skip: number;
  limit: number;
}

export async function inventoryItemsQuery(params: InventoryItemsQueryParams): Promise<InventoryItemModel[]> {
  const query: Record<string, unknown> = { branchId: params.branchId };
  if (params.itemType) query.itemType = params.itemType;
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.excludePrepared) query.excludePrepared = true;
  const response = await apiClient.get<ApiResponseEnvelope<InventoryItemDto[]>>("/inventory/items", {
    params: query,
  });
  const raw = response.data;
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
  return list.map(mapInventoryItemDtoToModel);
}

export async function inventoryItemsPaginatedQuery(
  params: InventoryItemsQueryParams & { skip: number; limit: number }
): Promise<PaginatedResult<InventoryItemModel>> {
  const query: Record<string, unknown> = {
    branchId: params.branchId,
    skip: params.skip,
    limit: params.limit,
  };
  if (params.itemType) query.itemType = params.itemType;
  if (params.search?.trim()) query.search = params.search.trim();
  if (params.excludePrepared) query.excludePrepared = true;
  const response: any = await apiClient.get<any>("/inventory/items", { params: query });
  const pagination = response?.pagination;
  const payload = response?.data?.data ?? response?.data;
  if (Array.isArray(payload)) {
    const mapped = payload.map(mapInventoryItemDtoToModel);
    return {
      items: mapped,
      total: Number(pagination?.total ?? mapped.length),
      skip: Number(pagination?.skip ?? params.skip),
      limit: Number(pagination?.limit ?? params.limit),
    };
  }
  return {
    items: Array.isArray(payload?.items) ? payload.items.map(mapInventoryItemDtoToModel) : [],
    total: Number(payload?.total ?? pagination?.total ?? 0),
    skip: Number(payload?.skip ?? pagination?.skip ?? params.skip),
    limit: Number(payload?.limit ?? pagination?.limit ?? params.limit),
  };
}
