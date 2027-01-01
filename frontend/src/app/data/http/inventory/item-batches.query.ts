import { apiClient } from "@/app/core/http/api-client";
import {
  mapRawInventoryBatchDtoToModel,
  type RawInventoryBatchDto,
} from "./inventory.dto";
import type { ApiResponseEnvelope } from "../dto/api-response.dto";
import type { RawInventoryBatchModel } from "@/app/models/inventory.model";

export interface ItemBatchesQueryParams {
  itemId: number;
  skip?: number;
  limit?: number;
}

export async function itemBatchesQuery(params: ItemBatchesQueryParams): Promise<RawInventoryBatchModel[]> {
  const response = await apiClient.get<ApiResponseEnvelope<RawInventoryBatchDto[]>>(`/inventory/items/${params.itemId}/batches`);
  const raw = response.data;
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
  return list.map(mapRawInventoryBatchDtoToModel);
}

export async function itemBatchesPaginatedQuery(
  params: ItemBatchesQueryParams & { skip: number; limit: number }
): Promise<{ items: RawInventoryBatchModel[]; total: number; skip: number; limit: number }> {
  const response: any = await apiClient.get<any>(`/inventory/items/${params.itemId}/batches`, {
    params: { skip: params.skip, limit: params.limit },
  });
  const pagination = response?.pagination;
  const payload = response?.data?.data ?? response?.data;
  if (Array.isArray(payload)) {
    const mapped = payload.map(mapRawInventoryBatchDtoToModel);
    return {
      items: mapped,
      total: Number(pagination?.total ?? mapped.length),
      skip: Number(pagination?.skip ?? params.skip),
      limit: Number(pagination?.limit ?? params.limit),
    };
  }
  return {
    items: Array.isArray(payload?.items) ? payload.items.map(mapRawInventoryBatchDtoToModel) : [],
    total: Number(payload?.total ?? pagination?.total ?? 0),
    skip: Number(payload?.skip ?? pagination?.skip ?? params.skip),
    limit: Number(payload?.limit ?? pagination?.limit ?? params.limit),
  };
}
