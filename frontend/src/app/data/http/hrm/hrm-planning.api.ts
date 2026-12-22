import { apiClient } from '@/app/core/http/api-client';
import type {
  DayPortion,
  HrmHolidayTypeModel,
  HrmRosterEntryModel,
  HrmShiftModel,
} from '@/app/models/hrm.model';

function unwrap<T = any>(res: any): T {
  return (res?.data?.data ?? res?.data ?? res) as T;
}

export type MonthlyRosterStatus = 'DRAFT' | 'OPEN' | 'LOCKED' | 'PUBLISHED';

export interface MonthlyRosterModel {
  id: number;
  monthYear: string;
  branchId: number | null;
  status: MonthlyRosterStatus;
  submissionDeadline: string | null;
  openedAt: string | null;
  publishedAt: string | null;
  notes: string;
  requestCount: number;
  pendingSwapCount: number;
}

export interface StaffingRequirementModel {
  id: number;
  branchId: number | null;
  roleId: number;
  roleName: string;
  shiftId: number;
  shiftName: string;
  shiftTime: string;
  dayOfWeek: number | null;
  specificDate: string | null;
  requiredCount: number;
}

export interface RosterRequestModel {
  id: number;
  monthlyRosterId: number;
  userId: number;
  userName: string;
  roleId: number | null;
  roleName: string;
  rosterDate: string;
  requestKind: 'OFF' | 'PREFERRED_SHIFT';
  holidayTypeId: number | null;
  holidayTypeName: string | null;
  holidayColor: string | null;
  shiftId: number | null;
  shiftName: string | null;
  dayPortion: DayPortion;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  notes: string;
}

export interface MyQuotaModel {
  holidayTypeId: number;
  holidayTypeName: string;
  isPaid: boolean;
  allowHalfDay: boolean;
  color: string;
  monthlyAllowed: number;
  monthlyUsed: number;
  annualAllowed: number;
  annualUsed: number;
  maxConsecutiveDays: number | null;
}

export interface PeerInfoModel {
  id: number;
  name: string;
  roleId: number;
  roleName: string;
}

export interface MyRosterBundleModel {
  monthYear: string;
  monthlyRoster: MonthlyRosterModel | null;
  roleName: string;
  roleId: number | null;
  monthlyOffAllowed: number;
  monthlyOffUsed: number;
  annualLeaveAllowed: number;
  graceMinutes: number;
  maxWeeklyHours: number;
  overtimeEligible: boolean;
  quotas: MyQuotaModel[];
  holidayTypes: HrmHolidayTypeModel[];
  shifts: HrmShiftModel[];
  myRequests: RosterRequestModel[];
  mySchedule: HrmRosterEntryModel[];
  teamSchedule: HrmRosterEntryModel[];
  sameRolePeers: PeerInfoModel[];
}

export interface OffSwapModel {
  id: number;
  branchId: number | null;
  roleId: number;
  roleName: string;
  requesterUserId: number;
  requesterUserName: string;
  requesterDate: string;
  targetUserId: number;
  targetUserName: string;
  targetDate: string;
  status: 'PENDING_PEER' | 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reason: string;
  adminNote: string;
  createdAt: string | null;
}

export interface GapItemModel {
  rosterDate: string;
  shiftId: number;
  shiftName: string;
  roleId: number;
  roleName: string;
  required: number;
  assigned: number;
  gap: number;
}

export interface ConflictItemModel {
  rosterDate: string;
  roleId: number;
  roleName: string;
  message: string;
  requestUserNames: string[];
}

export interface AutoFillResultModel {
  monthYear: string;
  assignedCount: number;
  approvedOffCount: number;
  conflicts: ConflictItemModel[];
  gaps: GapItemModel[];
}

const mapMonthly = (r: any): MonthlyRosterModel => ({
  id: Number(r?.id || 0),
  monthYear: r?.month_year || '',
  branchId: r?.branch_id ?? null,
  status: (r?.status || 'DRAFT') as MonthlyRosterStatus,
  submissionDeadline: r?.submission_deadline ?? null,
  openedAt: r?.opened_at ?? null,
  publishedAt: r?.published_at ?? null,
  notes: r?.notes || '',
  requestCount: Number(r?.request_count || 0),
  pendingSwapCount: Number(r?.pending_swap_count || 0),
});

const mapReq = (r: any): RosterRequestModel => ({
  id: Number(r?.id || 0),
  monthlyRosterId: Number(r?.monthly_roster_id || 0),
  userId: Number(r?.user_id || 0),
  userName: r?.user_name || '',
  roleId: r?.role_id ?? null,
  roleName: r?.role_name || '',
  rosterDate: r?.roster_date || '',
  requestKind: (r?.request_kind || 'OFF') as 'OFF' | 'PREFERRED_SHIFT',
  holidayTypeId: r?.holiday_type_id ?? null,
  holidayTypeName: r?.holiday_type_name ?? null,
  holidayColor: r?.holiday_color ?? null,
  shiftId: r?.shift_id ?? null,
  shiftName: r?.shift_name ?? null,
  dayPortion: (r?.day_portion || 'FULL_DAY') as DayPortion,
  status: (r?.status || 'PENDING') as 'PENDING' | 'APPROVED' | 'REJECTED',
  notes: r?.notes || '',
});

const mapEntry = (r: any): HrmRosterEntryModel => ({
  id: Number(r?.id || 0),
  userId: Number(r?.user_id || 0),
  userName: r?.user_name || '',
  rosterDate: r?.roster_date || '',
  branchId: r?.branch_id ?? null,
  entryKind: (r?.entry_kind || 'SHIFT') as 'SHIFT' | 'OFF',
  shiftId: r?.shift_id ?? null,
  shiftName: r?.shift_name ?? null,
  shiftTime: r?.shift_time ?? null,
  shiftColor: r?.shift_color ?? null,
  holidayTypeId: r?.holiday_type_id ?? null,
  holidayTypeName: r?.holiday_type_name ?? null,
  holidayColor: r?.holiday_color ?? null,
  isPaid: r?.is_paid ?? null,
  dayPortion: (r?.day_portion || 'FULL_DAY') as DayPortion,
  notes: r?.notes || '',
});

const mapSwap = (r: any): OffSwapModel => ({
  id: Number(r?.id || 0),
  branchId: r?.branch_id ?? null,
  roleId: Number(r?.role_id || 0),
  roleName: r?.role_name || '',
  requesterUserId: Number(r?.requester_user_id || 0),
  requesterUserName: r?.requester_user_name || '',
  requesterDate: r?.requester_date || '',
  targetUserId: Number(r?.target_user_id || 0),
  targetUserName: r?.target_user_name || '',
  targetDate: r?.target_date || '',
  status: r?.status || 'PENDING_PEER',
  reason: r?.reason || '',
  adminNote: r?.admin_note || '',
  createdAt: r?.created_at ?? null,
});

// Admin: Monthly Roster Lifecycle
export async function listMonthlyRostersApi(branchId?: number | null): Promise<MonthlyRosterModel[]> {
  const data = unwrap<any[]>(
    await apiClient.get('/hrm/monthly-rosters', { params: branchId ? { branchId } : {} }),
  );
  return Array.isArray(data) ? data.map(mapMonthly) : [];
}

export async function upsertMonthlyRosterApi(payload: {
  monthYear: string;
  branchId?: number | null;
  status: MonthlyRosterStatus;
  submissionDeadline?: string | null;
  notes?: string;
}): Promise<MonthlyRosterModel> {
  const res = await apiClient.put('/hrm/monthly-rosters', {
    month_year: payload.monthYear,
    branch_id: payload.branchId || null,
    status: payload.status,
    submission_deadline: payload.submissionDeadline || null,
    notes: payload.notes || '',
  });
  return mapMonthly(unwrap(res));
}

export async function deleteMonthlyRosterApi(monthlyRosterId: number): Promise<void> {
  await apiClient.delete(`/hrm/monthly-rosters/${monthlyRosterId}`);
}

export async function listMonthRequestsApi(monthlyRosterId: number): Promise<RosterRequestModel[]> {
  const data = unwrap<any[]>(await apiClient.get(`/hrm/monthly-rosters/${monthlyRosterId}/requests`));
  return Array.isArray(data) ? data.map(mapReq) : [];
}

export async function getMonthGapsApi(monthlyRosterId: number): Promise<GapItemModel[]> {
  const data = unwrap<any[]>(await apiClient.get(`/hrm/monthly-rosters/${monthlyRosterId}/gaps`));
  return Array.isArray(data)
    ? data.map((g) => ({
        rosterDate: g.roster_date,
        shiftId: g.shift_id,
        shiftName: g.shift_name,
        roleId: g.role_id,
        roleName: g.role_name,
        required: g.required,
        assigned: g.assigned,
        gap: g.gap,
      }))
    : [];
}

export async function autoFillMonthApi(monthlyRosterId: number): Promise<AutoFillResultModel> {
  const r = unwrap<any>(await apiClient.post(`/hrm/monthly-rosters/${monthlyRosterId}/auto-fill`));
  return {
    monthYear: r.month_year,
    assignedCount: r.assigned_count,
    approvedOffCount: r.approved_off_count,
    conflicts: (r.conflicts || []).map((c: any) => ({
      rosterDate: c.roster_date,
      roleId: c.role_id,
      roleName: c.role_name,
      message: c.message,
      requestUserNames: c.request_user_names || [],
    })),
    gaps: (r.gaps || []).map((g: any) => ({
      rosterDate: g.roster_date,
      shiftId: g.shift_id,
      shiftName: g.shift_name,
      roleId: g.role_id,
      roleName: g.role_name,
      required: g.required,
      assigned: g.assigned,
      gap: g.gap,
    })),
  };
}

// Admin: Staffing Requirements
export async function listStaffingRequirementsApi(branchId?: number | null): Promise<StaffingRequirementModel[]> {
  const data = unwrap<any[]>(
    await apiClient.get('/hrm/staffing-requirements', { params: branchId ? { branchId } : {} }),
  );
  return Array.isArray(data)
    ? data.map((r) => ({
        id: r.id,
        branchId: r.branch_id ?? null,
        roleId: r.role_id,
        roleName: r.role_name,
        shiftId: r.shift_id,
        shiftName: r.shift_name,
        shiftTime: r.shift_time,
        dayOfWeek: r.day_of_week ?? null,
        specificDate: r.specific_date ?? null,
        requiredCount: r.required_count,
      }))
    : [];
}

export async function createStaffingRequirementApi(payload: {
  branchId?: number | null;
  roleId: number;
  shiftId: number;
  dayOfWeek?: number | null;
  specificDate?: string | null;
  requiredCount: number;
}): Promise<StaffingRequirementModel> {
  const r = unwrap<any>(
    await apiClient.post('/hrm/staffing-requirements', {
      branch_id: payload.branchId || null,
      role_id: payload.roleId,
      shift_id: payload.shiftId,
      day_of_week: payload.dayOfWeek ?? null,
      specific_date: payload.specificDate || null,
      required_count: payload.requiredCount,
    }),
  );
  return {
    id: r.id,
    branchId: r.branch_id ?? null,
    roleId: r.role_id,
    roleName: r.role_name,
    shiftId: r.shift_id,
    shiftName: r.shift_name,
    shiftTime: r.shift_time,
    dayOfWeek: r.day_of_week ?? null,
    specificDate: r.specific_date ?? null,
    requiredCount: r.required_count,
  };
}

export async function deleteStaffingRequirementApi(reqId: number): Promise<void> {
  await apiClient.delete(`/hrm/staffing-requirements/${reqId}`);
}

// Self-Service: My Roster (All Staff)
export async function listMyVisibleMonthsApi(
  branchId?: number | null,
): Promise<MonthlyRosterModel[]> {
  const data = unwrap<any[]>(
    await apiClient.get('/hrm/my-roster/months', { params: branchId ? { branchId } : {} }),
  );
  return Array.isArray(data) ? data.map(mapMonthly) : [];
}

export async function getMyRosterApi(month: string, branchId?: number | null): Promise<MyRosterBundleModel> {
  const r = unwrap<any>(
    await apiClient.get('/hrm/my-roster', { params: { month, ...(branchId ? { branchId } : {}) } }),
  );
  return {
    monthYear: r.month_year,
    monthlyRoster: r.monthly_roster ? mapMonthly(r.monthly_roster) : null,
    roleName: r.role_name || '',
    roleId: r.role_id ?? null,
    monthlyOffAllowed: Number(r.monthly_off_allowed ?? 4),
    monthlyOffUsed: Number(r.monthly_off_used ?? 0),
    annualLeaveAllowed: Number(r.annual_leave_allowed ?? 14),
    graceMinutes: Number(r.grace_minutes ?? 10),
    maxWeeklyHours: Number(r.max_weekly_hours ?? 48),
    overtimeEligible: Boolean(r.overtime_eligible ?? true),
    quotas: (r.quotas || []).map((q: any) => ({
      holidayTypeId: q.holiday_type_id,
      holidayTypeName: q.holiday_type_name,
      isPaid: Boolean(q.is_paid),
      allowHalfDay: Boolean(q.allow_half_day),
      color: q.color || '#F59E0B',
      monthlyAllowed: Number(q.monthly_allowed ?? 0),
      monthlyUsed: Number(q.monthly_used ?? 0),
      annualAllowed: Number(q.annual_allowed ?? 0),
      annualUsed: Number(q.annual_used ?? 0),
      maxConsecutiveDays: q.max_consecutive_days ?? null,
    })),
    holidayTypes: (r.holiday_types || []).map((h: any) => ({
      id: h.id,
      restaurantId: h.restaurant_id,
      name: h.name,
      isPaid: Boolean(h.is_paid),
      allowHalfDay: Boolean(h.allow_half_day),
      countsTowardQuota: Boolean(h.counts_toward_quota),
      color: h.color || '#F59E0B',
      isActive: Boolean(h.is_active),
    })),
    shifts: (r.shifts || []).map((s: any) => ({
      id: s.id,
      restaurantId: s.restaurant_id,
      branchId: s.branch_id ?? null,
      name: s.name,
      startTime: s.start_time,
      endTime: s.end_time,
      breakMinutes: s.break_minutes,
      color: s.color || '#3B82F6',
      isActive: Boolean(s.is_active),
    })),
    myRequests: (r.my_requests || []).map(mapReq),
    mySchedule: (r.my_schedule || []).map(mapEntry),
    teamSchedule: (r.team_schedule || []).map(mapEntry),
    sameRolePeers: (r.same_role_peers || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      roleId: p.role_id,
      roleName: p.role_name,
    })),
  };
}

export async function createMyRosterRequestApi(payload: {
  monthYear: string;
  branchId?: number | null;
  rosterDate: string;
  requestKind: 'OFF' | 'PREFERRED_SHIFT';
  holidayTypeId?: number | null;
  shiftId?: number | null;
  dayPortion?: DayPortion;
  notes?: string;
}): Promise<RosterRequestModel> {
  const res = await apiClient.post('/hrm/my-roster/requests', {
    month_year: payload.monthYear,
    branch_id: payload.branchId || null,
    roster_date: payload.rosterDate,
    request_kind: payload.requestKind,
    holiday_type_id: payload.holidayTypeId || null,
    shift_id: payload.shiftId || null,
    day_portion: payload.dayPortion || 'FULL_DAY',
    notes: payload.notes || '',
  });
  return mapReq(unwrap(res));
}

export async function deleteMyRosterRequestApi(reqId: number): Promise<void> {
  await apiClient.delete(`/hrm/my-roster/requests/${reqId}`);
}

// Mutual Off-Day Swaps
export async function listMySwapsApi(): Promise<OffSwapModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/swaps'));
  return Array.isArray(data) ? data.map(mapSwap) : [];
}

export async function listAllSwapsApi(): Promise<OffSwapModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/swaps/all'));
  return Array.isArray(data) ? data.map(mapSwap) : [];
}

export async function createSwapApi(payload: {
  branchId?: number | null;
  requesterDate: string;
  targetUserId: number;
  targetDate: string;
  reason?: string;
}): Promise<OffSwapModel> {
  const res = await apiClient.post('/hrm/swaps', {
    branch_id: payload.branchId || null,
    requester_date: payload.requesterDate,
    target_user_id: payload.targetUserId,
    target_date: payload.targetDate,
    reason: payload.reason || '',
  });
  return mapSwap(unwrap(res));
}

export async function respondSwapApi(
  swapId: number,
  action: 'ACCEPT' | 'REJECT',
): Promise<OffSwapModel> {
  const res = await apiClient.post(`/hrm/swaps/${swapId}/respond`, { action });
  return mapSwap(unwrap(res));
}

export async function reviewSwapApi(
  swapId: number,
  action: 'APPROVE' | 'REJECT',
  adminNote = '',
): Promise<OffSwapModel> {
  const res = await apiClient.post(`/hrm/swaps/${swapId}/review`, { action, admin_note: adminNote });
  return mapSwap(unwrap(res));
}

export async function cancelSwapApi(swapId: number): Promise<void> {
  await apiClient.delete(`/hrm/swaps/${swapId}`);
}
