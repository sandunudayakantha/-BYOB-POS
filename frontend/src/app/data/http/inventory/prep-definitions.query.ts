import { apiClient } from "@/app/core/http/api-client";
import {
  mapKitchenPrepDefinitionDtoToModel,
  type KitchenPrepDefinitionDto,
} from "./inventory.dto";
import type { ApiResponseEnvelope } from "../dto/api-response.dto";
import type { KitchenPrepDefinitionModel } from "@/app/models/inventory.model";

export interface PrepDefinitionsQueryParams {
  branchId: number;
  rawItemId?: number;
  search?: string;
  skip?: number;
  limit?: number;
}

export async function prepDefinitionsQuery(params: PrepDefinitionsQueryParams): Promise<KitchenPrepDefinitionModel[]> {
  const queryParams: Record<string, unknown> = { branchId: params.branchId };
  if (params.rawItemId) queryParams.rawItemId = params.rawItemId;
  if (params.search?.trim()) queryParams.search = params.search.trim();

  const response = await apiClient.get<ApiResponseEnvelope<KitchenPrepDefinitionDto[]>>("/inventory/preps/definitions", {
    params: queryParams,
  });
  const raw = response.data;
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
  return list.map(mapKitchenPrepDefinitionDtoToModel);
}

export async function prepDefinitionsPaginatedQuery(
  params: PrepDefinitionsQueryParams & { skip: number; limit: number }
): Promise<{ items: KitchenPrepDefinitionModel[]; total: number; skip: number; limit: number }> {
  const queryParams: Record<string, unknown> = {
    branchId: params.branchId,
    skip: params.skip,
    limit: params.limit,
  };
  if (params.rawItemId) queryParams.rawItemId = params.rawItemId;
  if (params.search?.trim()) queryParams.search = params.search.trim();

  const response: any = await apiClient.get<any>("/inventory/preps/definitions", { params: queryParams });
  const pagination = response?.pagination;
  const payload = response?.data?.data ?? response?.data;
  if (Array.isArray(payload)) {
    const mapped = payload.map(mapKitchenPrepDefinitionDtoToModel);
    return {
      items: mapped,
      total: Number(pagination?.total ?? mapped.length),
      skip: Number(pagination?.skip ?? params.skip),
      limit: Number(pagination?.limit ?? params.limit),
    };
  }
  return {
    items: Array.isArray(payload?.items) ? payload.items.map(mapKitchenPrepDefinitionDtoToModel) : [],
    total: Number(payload?.total ?? pagination?.total ?? 0),
    skip: Number(payload?.skip ?? pagination?.skip ?? params.skip),
    limit: Number(payload?.limit ?? pagination?.limit ?? params.limit),
  };
}
