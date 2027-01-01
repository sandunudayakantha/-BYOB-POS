import { apiClient } from '@/app/core/http/api-client';

export interface SmsBalanceModel {
  configured: boolean;
  remaining_units: string | null;
  sender_id: string;
  mode?: 'tenant' | 'platform_managed' | 'platform_fallback' | 'unconfigured';
  error?: string | null;
}

export interface RestaurantSmsSettingsModel {
  restaurant_id: number;
  sms_provider: string;
  sms_mode: 'TENANT' | 'PLATFORM';
  sms_sender_id: string;
  has_api_token: boolean;
  masked_api_token: string;
  allow_platform_sms_fallback: boolean;
  platform_sms_quota: number;
  platform_sms_used: number;
  mode: 'tenant' | 'platform_managed' | 'platform_fallback' | 'unconfigured';
}

export interface CampaignAudienceCustomer {
  id: number;
  name: string;
  phone: string;
  normalized_phone: string | null;
  sms_opt_in: boolean;
  is_active: boolean;
}

export interface SmsCampaignModel {
  id: number;
  branch_id: number;
  name: string;
  message: string;
  sender_id: string;
  status: 'DRAFT' | 'SENDING' | 'SENT' | 'PARTIAL' | 'FAILED';
  recipient_count: number;
  sent_count: number;
  failed_count: number;
  created_by_id: number | null;
  sent_at: string | null;
  created_at: string;
}

export interface SmsCampaignRecipientModel {
  id: number;
  customer_id: number | null;
  customer_name: string;
  phone: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  provider_message_id: string | null;
  error_message: string | null;
  sent_at: string | null;
}

export interface SmsCampaignDetailModel extends SmsCampaignModel {
  recipients: SmsCampaignRecipientModel[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  skip: number;
  limit: number;
}

function unwrapPaginated<T>(response: any, fallbackSkip: number, fallbackLimit: number): PaginatedResponse<T> {
  const pagination = response?.pagination;
  const payload = response?.data?.data ?? response?.data;
  if (Array.isArray(payload)) {
    return {
      items: payload as T[],
      total: Number(pagination?.total ?? payload.length),
      skip: Number(pagination?.skip ?? fallbackSkip),
      limit: Number(pagination?.limit ?? fallbackLimit),
    };
  }
  return {
    items: Array.isArray(payload?.items) ? (payload.items as T[]) : [],
    total: Number(payload?.total ?? pagination?.total ?? 0),
    skip: Number(payload?.skip ?? pagination?.skip ?? fallbackSkip),
    limit: Number(payload?.limit ?? pagination?.limit ?? fallbackLimit),
  };
}

export async function getSmsBalance(): Promise<SmsBalanceModel> {
  const res: any = await apiClient.get('/campaigns/balance');
  return (res?.data?.data ?? res?.data ?? res) as SmsBalanceModel;
}

export async function getSmsSettings(): Promise<RestaurantSmsSettingsModel> {
  const res: any = await apiClient.get('/campaigns/settings');
  return (res?.data?.data ?? res?.data ?? res) as RestaurantSmsSettingsModel;
}

export async function updateSmsSettings(payload: {
  sms_sender_id: string;
  sms_api_token?: string;
  clear_api_token?: boolean;
}): Promise<RestaurantSmsSettingsModel> {
  const res: any = await apiClient.put('/campaigns/settings', payload);
  return (res?.data?.data ?? res?.data ?? res) as RestaurantSmsSettingsModel;
}

export async function adminGetSmsSettings(restaurantId: number): Promise<RestaurantSmsSettingsModel> {
  const res: any = await apiClient.get(`/admin/restaurants/${restaurantId}/sms-settings`);
  return (res?.data?.data ?? res?.data ?? res) as RestaurantSmsSettingsModel;
}

export async function adminUpdateSmsSettings(
  restaurantId: number,
  payload: { sms_mode: 'TENANT' | 'PLATFORM'; sms_sender_id: string; allow_platform_sms_fallback: boolean }
): Promise<RestaurantSmsSettingsModel> {
  const res: any = await apiClient.put(`/admin/restaurants/${restaurantId}/sms-settings`, payload);
  return (res?.data?.data ?? res?.data ?? res) as RestaurantSmsSettingsModel;
}

export async function adminRefillSmsQuota(
  restaurantId: number,
  units: number
): Promise<RestaurantSmsSettingsModel> {
  const res: any = await apiClient.post(`/admin/restaurants/${restaurantId}/sms-settings/refill`, { units });
  return (res?.data?.data ?? res?.data ?? res) as RestaurantSmsSettingsModel;
}

export async function listCampaignAudience(params: {
  branchId: number;
  search?: string;
  skip: number;
  limit: number;
}): Promise<PaginatedResponse<CampaignAudienceCustomer>> {
  const query: Record<string, unknown> = {
    branchId: params.branchId,
    skip: params.skip,
    limit: params.limit,
  };
  if (params.search?.trim()) query.search = params.search.trim();
  const res: any = await apiClient.get('/campaigns/audience', { params: query });
  return unwrapPaginated<CampaignAudienceCustomer>(res, params.skip, params.limit);
}

export async function listCampaigns(params: {
  branchId: number;
  skip: number;
  limit: number;
}): Promise<PaginatedResponse<SmsCampaignModel>> {
  const res: any = await apiClient.get('/campaigns', {
    params: {
      branchId: params.branchId,
      skip: params.skip,
      limit: params.limit,
    },
  });
  return unwrapPaginated<SmsCampaignModel>(res, params.skip, params.limit);
}

export async function createCampaign(payload: {
  branch_id: number;
  name: string;
  message: string;
  send_to_all_opted_in: boolean;
  customer_ids: number[];
  send_now: boolean;
}): Promise<SmsCampaignDetailModel> {
  const res: any = await apiClient.post('/campaigns', payload);
  return (res?.data?.data ?? res?.data ?? res) as SmsCampaignDetailModel;
}

export async function getCampaignDetail(campaignId: number): Promise<SmsCampaignDetailModel> {
  const res: any = await apiClient.get(`/campaigns/${campaignId}`);
  return (res?.data?.data ?? res?.data ?? res) as SmsCampaignDetailModel;
}

export async function sendCampaign(campaignId: number): Promise<SmsCampaignDetailModel> {
  const res: any = await apiClient.post(`/campaigns/${campaignId}/send`);
  return (res?.data?.data ?? res?.data ?? res) as SmsCampaignDetailModel;
}
