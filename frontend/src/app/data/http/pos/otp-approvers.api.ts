import { apiClient } from '@/app/core/http/api-client';

export interface OtpApproverConfigModel {
  id: number;
  restaurant_id: number;
  branch_id: number;
  branch_name: string;
  target_type: 'USER' | 'PHONE';
  user_id: number | null;
  user_name: string | null;
  user_role: string | null;
  label: string;
  phone: string;
  masked_phone: string;
  allow_discount: boolean;
  allow_void: boolean;
  allow_reduce_printed: boolean;
  is_active: boolean;
}

export interface RoleEligibleApproverModel {
  user_id: number;
  name: string;
  role: string;
  masked_phone: string;
}

export interface OtpApproverListResponse {
  configs: OtpApproverConfigModel[];
  role_approvers: RoleEligibleApproverModel[];
}

export interface OtpApproverConfigCreatePayload {
  branch_id: number;
  target_type: 'USER' | 'PHONE';
  user_id?: number;
  label?: string;
  phone?: string;
  allow_discount: boolean;
  allow_void: boolean;
  allow_reduce_printed: boolean;
  is_active?: boolean;
}

export interface OtpApproverConfigUpdatePayload {
  label?: string;
  phone?: string;
  allow_discount?: boolean;
  allow_void?: boolean;
  allow_reduce_printed?: boolean;
  is_active?: boolean;
}

export async function listOtpApproverConfigs(branchId: number): Promise<OtpApproverListResponse> {
  const res = await apiClient.get<{ data: OtpApproverListResponse }>('/pos/otp-approvers', {
    params: { branchId },
  });
  return res.data?.data ?? (res.data as unknown as OtpApproverListResponse);
}

export async function createOtpApproverConfig(
  payload: OtpApproverConfigCreatePayload,
): Promise<OtpApproverConfigModel> {
  const res = await apiClient.post<{ data: OtpApproverConfigModel }>('/pos/otp-approvers', payload);
  return res.data?.data ?? (res.data as unknown as OtpApproverConfigModel);
}

export async function updateOtpApproverConfig(
  configId: number,
  payload: OtpApproverConfigUpdatePayload,
): Promise<OtpApproverConfigModel> {
  const res = await apiClient.put<{ data: OtpApproverConfigModel }>(
    `/pos/otp-approvers/${configId}`,
    payload,
  );
  return res.data?.data ?? (res.data as unknown as OtpApproverConfigModel);
}

export async function deleteOtpApproverConfig(configId: number): Promise<void> {
  await apiClient.delete(`/pos/otp-approvers/${configId}`);
}
