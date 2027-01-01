import { apiClient } from '@/app/core/http/api-client';

export interface ModifierOptionModel {
  id: number;
  modifier_group_id: number;
  name: string;
  price_delta: number;
  inventory_item_id: number | null;
  inventory_item_name: string | null;
  uom_id: number | null;
  uom_symbol: string | null;
  quantity: number | null;
  wastage_factor_percent: number;
  sort_order: number;
  is_active: boolean;
}

export interface ModifierGroupModel {
  id: number;
  restaurant_id: number;
  branch_id: number;
  name: string;
  selection_type: 'SINGLE' | 'MULTIPLE';
  min_select: number;
  max_select: number | null;
  sort_order: number;
  is_active: boolean;
  options: ModifierOptionModel[];
  linked_product_ids: number[];
}

export interface ModifierOptionInput {
  name: string;
  price_delta: number;
  inventory_item_id?: number | null;
  uom_id?: number | null;
  quantity?: number | null;
  wastage_factor_percent?: number;
  sort_order?: number;
  is_active?: boolean;
}

export interface ModifierGroupCreateInput {
  branch_id: number;
  name: string;
  selection_type: 'SINGLE' | 'MULTIPLE';
  min_select: number;
  max_select?: number | null;
  sort_order?: number;
  is_active?: boolean;
  options?: ModifierOptionInput[];
}

function unwrap<T>(res: any): T {
  return (res?.data?.data ?? res?.data ?? res) as T;
}

export async function listModifierGroups(branchId: number): Promise<ModifierGroupModel[]> {
  const res = await apiClient.get('/modifiers/groups', { params: { branch_id: branchId } });
  const data = unwrap<ModifierGroupModel[]>(res);
  return Array.isArray(data) ? data : [];
}

export async function createModifierGroup(payload: ModifierGroupCreateInput): Promise<ModifierGroupModel> {
  const res = await apiClient.post('/modifiers/groups', payload);
  return unwrap<ModifierGroupModel>(res);
}

export async function updateModifierGroup(
  groupId: number,
  payload: Partial<ModifierGroupCreateInput>
): Promise<ModifierGroupModel> {
  const res = await apiClient.put(`/modifiers/groups/${groupId}`, payload);
  return unwrap<ModifierGroupModel>(res);
}

export async function deleteModifierGroup(groupId: number): Promise<void> {
  await apiClient.delete(`/modifiers/groups/${groupId}`);
}

export async function addModifierOption(
  groupId: number,
  payload: ModifierOptionInput
): Promise<ModifierOptionModel> {
  const res = await apiClient.post(`/modifiers/groups/${groupId}/options`, payload);
  return unwrap<ModifierOptionModel>(res);
}

export async function updateModifierOption(
  optionId: number,
  payload: Partial<ModifierOptionInput>
): Promise<ModifierOptionModel> {
  const res = await apiClient.put(`/modifiers/options/${optionId}`, payload);
  return unwrap<ModifierOptionModel>(res);
}

export async function deleteModifierOption(optionId: number): Promise<void> {
  await apiClient.delete(`/modifiers/options/${optionId}`);
}

export async function getProductModifierGroups(productId: number): Promise<ModifierGroupModel[]> {
  const res = await apiClient.get(`/modifiers/products/${productId}`);
  const data = unwrap<ModifierGroupModel[]>(res);
  return Array.isArray(data) ? data : [];
}

export async function assignProductModifierGroups(
  productId: number,
  modifierGroupIds: number[]
): Promise<ModifierGroupModel[]> {
  const res = await apiClient.put(`/modifiers/products/${productId}`, {
    modifier_group_ids: modifierGroupIds,
  });
  const data = unwrap<ModifierGroupModel[]>(res);
  return Array.isArray(data) ? data : [];
}
