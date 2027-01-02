import { apiClient } from '@/app/core/http/api-client';
import type {
  DayPortion,
  HrmHolidayTypeModel,
  HrmRolePolicyModel,
  HrmRosterEntryModel,
  HrmShiftModel,
  RosterEntryKind,
  UserLeaveBalanceModel,
} from '@/app/models/hrm.model';

function unwrap<T = any>(res: any): T {
  return (res?.data?.data ?? res?.data ?? res) as T;
}

function mapShift(raw: any): HrmShiftModel {
  const startTime = raw?.start_time || '';
  const endTime = raw?.end_time || '';
  const timeSegments = Array.isArray(raw?.time_segments) && raw.time_segments.length > 0
    ? raw.time_segments.map((seg: any) => ({
        startTime: seg?.start_time || '',
        endTime: seg?.end_time || '',
        endsNextDay: Boolean(seg?.ends_next_day),
      }))
    : startTime && endTime
      ? [{ startTime, endTime, endsNextDay: endTime <= startTime }]
      : [];
  return {
    id: Number(raw?.id || 0),
    restaurantId: Number(raw?.restaurant_id || 0),
    branchId: raw?.branch_id ?? null,
    name: raw?.name || '',
    startTime,
    endTime,
    timeSegments,
    displayTime: raw?.display_time || `${startTime}–${endTime}`,
    totalMinutes: Number(raw?.total_minutes || 0),
    breakMinutes: Number(raw?.break_minutes || 0),
    color: raw?.color || '#3B82F6',
    isActive: Boolean(raw?.is_active ?? true),
  };
}

function mapHoliday(raw: any): HrmHolidayTypeModel {
  return {
    id: Number(raw?.id || 0),
    restaurantId: Number(raw?.restaurant_id || 0),
    name: raw?.name || '',
    isPaid: Boolean(raw?.is_paid ?? true),
    allowHalfDay: Boolean(raw?.allow_half_day ?? true),
    countsTowardQuota: Boolean(raw?.counts_toward_quota ?? true),
    color: raw?.color || '#F59E0B',
    isActive: Boolean(raw?.is_active ?? true),
  };
}

function mapPolicy(raw: any): HrmRolePolicyModel {
  return {
    id: raw?.id ?? null,
    roleId: Number(raw?.role_id || 0),
    roleName: raw?.role_name || '',
    monthlyOffDays: Number(raw?.monthly_off_days ?? 4),
    annualLeaveDays: Number(raw?.annual_leave_days ?? 14),
    defaultShiftId: raw?.default_shift_id ?? null,
    defaultShiftName: raw?.default_shift_name ?? null,
    graceMinutes: Number(raw?.grace_minutes ?? 10),
    maxWeeklyHours: Number(raw?.max_weekly_hours ?? 48),
    overtimeEligible: Boolean(raw?.overtime_eligible ?? true),
    leaveQuotas: Array.isArray(raw?.leave_quotas)
      ? raw.leave_quotas.map((q: any) => ({
          holidayTypeId: Number(q?.holiday_type_id || 0),
          holidayTypeName: q?.holiday_type_name || '',
          isPaid: Boolean(q?.is_paid ?? true),
          color: q?.color || '#F59E0B',
          monthlyAllowance: Number(q?.monthly_allowance ?? 0),
          annualAllowance: Number(q?.annual_allowance ?? 0),
          maxConsecutiveDays:
            q?.max_consecutive_days === null || q?.max_consecutive_days === undefined
              ? null
              : Number(q.max_consecutive_days),
          notes: q?.notes || '',
        }))
      : [],
  };
}

function mapRoster(raw: any): HrmRosterEntryModel {
  return {
    id: Number(raw?.id || 0),
    userId: Number(raw?.user_id || 0),
    userName: raw?.user_name || '',
    rosterDate: raw?.roster_date || '',
    branchId: raw?.branch_id ?? null,
    entryKind: (raw?.entry_kind || 'SHIFT') as RosterEntryKind,
    shiftId: raw?.shift_id ?? null,
    shiftName: raw?.shift_name ?? null,
    shiftTime: raw?.shift_time ?? null,
    shiftColor: raw?.shift_color ?? null,
    holidayTypeId: raw?.holiday_type_id ?? null,
    holidayTypeName: raw?.holiday_type_name ?? null,
    holidayColor: raw?.holiday_color ?? null,
    isPaid: raw?.is_paid ?? null,
    dayPortion: (raw?.day_portion || 'FULL_DAY') as DayPortion,
    notes: raw?.notes || '',
  };
}

// Shifts
export async function listShiftsApi(): Promise<HrmShiftModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/shifts'));
  return Array.isArray(data) ? data.map(mapShift) : [];
}

export async function createShiftApi(payload: {
  branchId?: number | null;
  name: string;
  startTime: string;
  endTime: string;
  timeSegments?: Array<{ startTime: string; endTime: string }>;
  breakMinutes: number;
  color?: string;
}): Promise<HrmShiftModel> {
  const res = await apiClient.post('/hrm/shifts', {
    branch_id: payload.branchId || null,
    name: payload.name,
    start_time: payload.startTime,
    end_time: payload.endTime,
    ...(payload.timeSegments && payload.timeSegments.length > 0
      ? {
          time_segments: payload.timeSegments.map((s) => ({
            start_time: s.startTime,
            end_time: s.endTime,
          })),
        }
      : {}),
    break_minutes: payload.breakMinutes,
    ...(payload.color ? { color: payload.color } : {}),
  });
  return mapShift(unwrap(res));
}

export async function updateShiftApi(
  shiftId: number,
  payload: Partial<{
    name: string;
    startTime: string;
    endTime: string;
    timeSegments: Array<{ startTime: string; endTime: string }>;
    breakMinutes: number;
    color: string;
    isActive: boolean;
  }>,
): Promise<HrmShiftModel> {
  const res = await apiClient.patch(`/hrm/shifts/${shiftId}`, {
    ...(payload.name !== undefined ? { name: payload.name } : {}),
    ...(payload.startTime !== undefined ? { start_time: payload.startTime } : {}),
    ...(payload.endTime !== undefined ? { end_time: payload.endTime } : {}),
    ...(payload.timeSegments !== undefined
      ? {
          time_segments: payload.timeSegments.map((s) => ({
            start_time: s.startTime,
            end_time: s.endTime,
          })),
        }
      : {}),
    ...(payload.breakMinutes !== undefined ? { break_minutes: payload.breakMinutes } : {}),
    ...(payload.color !== undefined ? { color: payload.color } : {}),
    ...(payload.isActive !== undefined ? { is_active: payload.isActive } : {}),
  });
  return mapShift(unwrap(res));
}

export async function deleteShiftApi(shiftId: number): Promise<void> {
  await apiClient.delete(`/hrm/shifts/${shiftId}`);
}

// Holiday Types
export async function listHolidayTypesApi(): Promise<HrmHolidayTypeModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/holiday-types'));
  return Array.isArray(data) ? data.map(mapHoliday) : [];
}

export async function createHolidayTypeApi(payload: {
  name: string;
  isPaid: boolean;
  allowHalfDay: boolean;
  countsTowardQuota: boolean;
  color?: string;
}): Promise<HrmHolidayTypeModel> {
  const res = await apiClient.post('/hrm/holiday-types', {
    name: payload.name,
    is_paid: payload.isPaid,
    allow_half_day: payload.allowHalfDay,
    counts_toward_quota: payload.countsTowardQuota,
    ...(payload.color ? { color: payload.color } : {}),
  });
  return mapHoliday(unwrap(res));
}

export async function deleteHolidayTypeApi(holidayId: number): Promise<void> {
  await apiClient.delete(`/hrm/holiday-types/${holidayId}`);
}

// Role Policies
export async function listRolePoliciesApi(): Promise<HrmRolePolicyModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/role-policies'));
  return Array.isArray(data) ? data.map(mapPolicy) : [];
}

export async function upsertRolePolicyApi(payload: {
  roleId: number;
  monthlyOffDays: number;
  annualLeaveDays: number;
  defaultShiftId?: number | null;
  graceMinutes?: number;
  maxWeeklyHours?: number;
  overtimeEligible?: boolean;
  leaveQuotas?: Array<{
    holidayTypeId: number;
    monthlyAllowance: number;
    annualAllowance: number;
    maxConsecutiveDays: number | null;
    notes?: string;
  }>;
}): Promise<HrmRolePolicyModel> {
  const res = await apiClient.put('/hrm/role-policies', {
    role_id: payload.roleId,
    monthly_off_days: payload.monthlyOffDays,
    annual_leave_days: payload.annualLeaveDays,
    default_shift_id: payload.defaultShiftId || null,
    grace_minutes: payload.graceMinutes ?? 10,
    max_weekly_hours: payload.maxWeeklyHours ?? 48,
    overtime_eligible: payload.overtimeEligible ?? true,
    ...(payload.leaveQuotas
      ? {
          leave_quotas: payload.leaveQuotas.map((q) => ({
            holiday_type_id: q.holidayTypeId,
            monthly_allowance: q.monthlyAllowance,
            annual_allowance: q.annualAllowance,
            max_consecutive_days: q.maxConsecutiveDays,
            notes: q.notes || '',
          })),
        }
      : {}),
  });
  return mapPolicy(unwrap(res));
}

// Roster & Leave Balances
export async function listRosterApi(params: {
  startDate: string;
  endDate: string;
  userId?: number;
}): Promise<HrmRosterEntryModel[]> {
  const data = unwrap<any[]>(await apiClient.get('/hrm/roster', { params }));
  return Array.isArray(data) ? data.map(mapRoster) : [];
}

export async function upsertRosterEntryApi(payload: {
  userId: number;
  rosterDate: string;
  branchId?: number | null;
  entryKind: RosterEntryKind;
  shiftId?: number | null;
  holidayTypeId?: number | null;
  dayPortion: DayPortion;
  notes?: string;
}): Promise<HrmRosterEntryModel> {
  const res = await apiClient.put('/hrm/roster', {
    user_id: payload.userId,
    roster_date: payload.rosterDate,
    branch_id: payload.branchId || null,
    entry_kind: payload.entryKind,
    shift_id: payload.shiftId || null,
    holiday_type_id: payload.holidayTypeId || null,
    day_portion: payload.dayPortion,
    notes: payload.notes || '',
  });
  return mapRoster(unwrap(res));
}

export async function bulkAssignRosterApi(payload: {
  userIds: number[];
  dates: string[];
  branchId?: number | null;
  entryKind: RosterEntryKind;
  shiftId?: number | null;
  holidayTypeId?: number | null;
  dayPortion: DayPortion;
  notes?: string;
}): Promise<{ updatedCount: number }> {
  const res = await apiClient.post('/hrm/roster/bulk', {
    user_ids: payload.userIds,
    dates: payload.dates,
    branch_id: payload.branchId || null,
    entry_kind: payload.entryKind,
    shift_id: payload.shiftId || null,
    holiday_type_id: payload.holidayTypeId || null,
    day_portion: payload.dayPortion,
    notes: payload.notes || '',
  });
  const d = unwrap<any>(res);
  return { updatedCount: Number(d?.updated_count || 0) };
}

export async function copyWeekRosterApi(payload: {
  sourceWeekStart: string;
  targetWeekStart: string;
}): Promise<{ copiedCount: number }> {
  const res = await apiClient.post('/hrm/roster/copy-week', {
    source_week_start: payload.sourceWeekStart,
    target_week_start: payload.targetWeekStart,
  });
  const d = unwrap<any>(res);
  return { copiedCount: Number(d?.copied_count || 0) };
}

export async function deleteRosterEntryApi(entryId: number): Promise<void> {
  await apiClient.delete(`/hrm/roster/${entryId}`);
}

export async function getLeaveBalancesApi(monthDate?: string): Promise<UserLeaveBalanceModel[]> {
  const data = unwrap<any[]>(
    await apiClient.get('/hrm/leave-balances', {
      params: monthDate ? { monthDate } : undefined,
    }),
  );
  return Array.isArray(data)
    ? data.map((r) => ({
        userId: Number(r.user_id),
        userName: r.user_name || '',
        roleId: r.role_id ?? null,
        roleName: r.role_name || '',
        monthlyOffAllowed: Number(r.monthly_off_allowed ?? 4),
        monthlyOffUsed: Number(r.monthly_off_used ?? 0),
        monthlyOffRemaining: Number(r.monthly_off_remaining ?? 4),
        defaultShiftName: r.default_shift_name ?? null,
      }))
    : [];
}
