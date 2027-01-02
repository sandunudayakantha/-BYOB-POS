export interface HrmShiftTimeSegmentModel {
  startTime: string;
  endTime: string;
  endsNextDay?: boolean;
}

export interface HrmShiftModel {
  id: number;
  restaurantId: number;
  branchId: number | null;
  name: string;
  startTime: string;
  endTime: string;
  timeSegments: HrmShiftTimeSegmentModel[];
  displayTime: string;
  totalMinutes: number;
  breakMinutes: number;
  color: string;
  isActive: boolean;
}

export interface HrmRoleLeaveQuotaModel {
  holidayTypeId: number;
  holidayTypeName: string;
  isPaid: boolean;
  color: string;
  monthlyAllowance: number;
  annualAllowance: number;
  maxConsecutiveDays: number | null;
  notes: string;
}

export interface HrmRolePolicyModel {
  id: number | null;
  roleId: number;
  roleName: string;
  monthlyOffDays: number;
  annualLeaveDays: number;
  defaultShiftId: number | null;
  defaultShiftName: string | null;
  graceMinutes: number;
  maxWeeklyHours: number;
  overtimeEligible: boolean;
  leaveQuotas: HrmRoleLeaveQuotaModel[];
}

export interface HrmHolidayTypeModel {
  id: number;
  restaurantId: number;
  name: string;
  isPaid: boolean;
  allowHalfDay: boolean;
  countsTowardQuota: boolean;
  color: string;
  isActive: boolean;
}

export type RosterEntryKind = 'SHIFT' | 'OFF';
export type DayPortion = 'FULL_DAY' | 'HALF_DAY_AM' | 'HALF_DAY_PM';

export interface HrmRosterEntryModel {
  id: number;
  userId: number;
  userName: string;
  rosterDate: string;
  branchId: number | null;
  entryKind: RosterEntryKind;
  shiftId: number | null;
  shiftName: string | null;
  shiftTime: string | null;
  shiftColor: string | null;
  holidayTypeId: number | null;
  holidayTypeName: string | null;
  holidayColor: string | null;
  isPaid: boolean | null;
  dayPortion: DayPortion;
  notes: string;
}

export interface UserLeaveBalanceModel {
  userId: number;
  userName: string;
  roleId: number | null;
  roleName: string;
  monthlyOffAllowed: number;
  monthlyOffUsed: number;
  monthlyOffRemaining: number;
  defaultShiftName: string | null;
}
