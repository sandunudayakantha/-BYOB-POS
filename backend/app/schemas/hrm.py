from datetime import date, time
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


# ----------------- Shifts -----------------
class HrmShiftTimeSegment(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    start_time: time
    end_time: time


class HrmShiftCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: Optional[int] = Field(default=None, gt=0)
    name: str = Field(..., min_length=1, max_length=100)
    start_time: time
    end_time: time
    time_segments: Optional[list[HrmShiftTimeSegment]] = None
    break_minutes: int = Field(default=0, ge=0, le=300)
    color: str = Field(default="#3B82F6", max_length=30)
    is_active: bool = True


class HrmShiftUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: Optional[int] = Field(default=None, gt=0)
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    time_segments: Optional[list[HrmShiftTimeSegment]] = None
    break_minutes: Optional[int] = Field(default=None, ge=0, le=300)
    color: Optional[str] = Field(default=None, max_length=30)
    is_active: Optional[bool] = None


class HrmShiftSegmentResponse(BaseModel):
    start_time: str
    end_time: str
    ends_next_day: bool = False


class HrmShiftResponse(BaseModel):
    id: int
    restaurant_id: int
    branch_id: Optional[int] = None
    name: str
    start_time: str
    end_time: str
    time_segments: list[HrmShiftSegmentResponse] = Field(default_factory=list)
    display_time: str = ""
    total_minutes: int = 0
    break_minutes: int
    color: str
    is_active: bool


# ----------------- Role Off-Day, Holiday Quotas & HRM Rules -----------------
class HrmRoleLeaveQuotaInput(BaseModel):
    holiday_type_id: int = Field(..., gt=0)
    monthly_allowance: float = Field(default=0.0, ge=0, le=31)
    annual_allowance: float = Field(default=0.0, ge=0, le=365)
    max_consecutive_days: Optional[int] = Field(default=None, ge=1, le=365)
    notes: str = Field(default="", max_length=250)


class HrmRoleLeaveQuotaResponse(BaseModel):
    holiday_type_id: int
    holiday_type_name: str
    is_paid: bool = True
    color: str = "#F59E0B"
    monthly_allowance: float = 0.0
    annual_allowance: float = 0.0
    max_consecutive_days: Optional[int] = None
    notes: str = ""


class HrmRolePolicyUpsert(BaseModel):
    role_id: int = Field(..., gt=0)
    monthly_off_days: float = Field(default=4.0, ge=0, le=31)
    annual_leave_days: float = Field(default=14.0, ge=0, le=365)
    default_shift_id: Optional[int] = Field(default=None, gt=0)
    grace_minutes: int = Field(default=10, ge=0, le=180)
    max_weekly_hours: float = Field(default=48.0, ge=0, le=168)
    overtime_eligible: bool = True
    leave_quotas: Optional[list[HrmRoleLeaveQuotaInput]] = None


class HrmRolePolicyResponse(BaseModel):
    id: Optional[int] = None
    role_id: int
    role_name: str
    monthly_off_days: float
    annual_leave_days: float
    default_shift_id: Optional[int] = None
    default_shift_name: Optional[str] = None
    grace_minutes: int = 10
    max_weekly_hours: float = 48.0
    overtime_eligible: bool = True
    leave_quotas: list[HrmRoleLeaveQuotaResponse] = []


# ----------------- Holiday / Leave Types -----------------
class HrmHolidayTypeCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=1, max_length=100)
    is_paid: bool = True
    allow_half_day: bool = True
    counts_toward_quota: bool = True
    color: str = Field(default="#F59E0B", max_length=30)
    is_active: bool = True


class HrmHolidayTypeUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    is_paid: Optional[bool] = None
    allow_half_day: Optional[bool] = None
    counts_toward_quota: Optional[bool] = None
    color: Optional[str] = Field(default=None, max_length=30)
    is_active: Optional[bool] = None


class HrmHolidayTypeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    name: str
    is_paid: bool
    allow_half_day: bool
    counts_toward_quota: bool
    color: str
    is_active: bool


# ----------------- Roster Entries & Bulk Assignment -----------------
EntryKindLiteral = Literal["SHIFT", "OFF"]
DayPortionLiteral = Literal["FULL_DAY", "HALF_DAY_AM", "HALF_DAY_PM"]


class HrmRosterUpsert(BaseModel):
    user_id: int = Field(..., gt=0)
    roster_date: date
    branch_id: Optional[int] = Field(default=None, gt=0)
    entry_kind: EntryKindLiteral = "SHIFT"
    shift_id: Optional[int] = Field(default=None, gt=0)
    holiday_type_id: Optional[int] = Field(default=None, gt=0)
    day_portion: DayPortionLiteral = "FULL_DAY"
    notes: str = Field(default="", max_length=500)


class HrmBulkRosterAssign(BaseModel):
    user_ids: list[int] = Field(..., min_length=1)
    dates: list[date] = Field(..., min_length=1)
    branch_id: Optional[int] = Field(default=None, gt=0)
    entry_kind: EntryKindLiteral = "SHIFT"
    shift_id: Optional[int] = Field(default=None, gt=0)
    holiday_type_id: Optional[int] = Field(default=None, gt=0)
    day_portion: DayPortionLiteral = "FULL_DAY"
    notes: str = Field(default="", max_length=500)


class HrmCopyWeekRequest(BaseModel):
    source_week_start: date
    target_week_start: date
    user_ids: Optional[list[int]] = None


class HrmRosterEntryResponse(BaseModel):
    id: int
    user_id: int
    user_name: str
    roster_date: date
    branch_id: Optional[int] = None
    entry_kind: str
    shift_id: Optional[int] = None
    shift_name: Optional[str] = None
    shift_time: Optional[str] = None
    shift_color: Optional[str] = None
    holiday_type_id: Optional[int] = None
    holiday_type_name: Optional[str] = None
    holiday_color: Optional[str] = None
    is_paid: Optional[bool] = None
    day_portion: str
    notes: str


class UserLeaveBalanceItem(BaseModel):
    user_id: int
    user_name: str
    role_id: Optional[int] = None
    role_name: str
    monthly_off_allowed: float
    monthly_off_used: float
    monthly_off_remaining: float
    default_shift_name: Optional[str] = None


# ----------------- Monthly Roster Lifecycle -----------------
MonthlyRosterStatusLiteral = Literal["DRAFT", "OPEN", "LOCKED", "PUBLISHED"]


class HrmMonthlyRosterUpsert(BaseModel):
    month_year: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    branch_id: Optional[int] = Field(default=None, gt=0)
    status: MonthlyRosterStatusLiteral = "DRAFT"
    submission_deadline: Optional[date] = None
    notes: str = Field(default="", max_length=500)


class HrmMonthlyRosterResponse(BaseModel):
    id: int
    month_year: str
    branch_id: Optional[int] = None
    status: str
    submission_deadline: Optional[date] = None
    opened_at: Optional[date] = None
    published_at: Optional[date] = None
    notes: str = ""
    request_count: int = 0
    pending_swap_count: int = 0


# ----------------- Staffing Requirements -----------------
class HrmStaffingRequirementCreate(BaseModel):
    branch_id: Optional[int] = Field(default=None, gt=0)
    role_id: int = Field(..., gt=0)
    shift_id: int = Field(..., gt=0)
    day_of_week: Optional[int] = Field(default=None, ge=0, le=6)  # 0=Mon..6=Sun
    specific_date: Optional[date] = None
    required_count: int = Field(..., ge=1, le=200)


class HrmStaffingRequirementResponse(BaseModel):
    id: int
    branch_id: Optional[int] = None
    role_id: int
    role_name: str
    shift_id: int
    shift_name: str
    shift_time: str
    day_of_week: Optional[int] = None
    specific_date: Optional[date] = None
    required_count: int


# ----------------- Staff Self-Service Roster Requests -----------------
RequestKindLiteral = Literal["OFF", "PREFERRED_SHIFT"]


class HrmRosterRequestCreate(BaseModel):
    month_year: str = Field(..., pattern=r"^\d{4}-\d{2}$")
    branch_id: Optional[int] = Field(default=None, gt=0)
    roster_date: date
    request_kind: RequestKindLiteral = "OFF"
    holiday_type_id: Optional[int] = Field(default=None, gt=0)
    shift_id: Optional[int] = Field(default=None, gt=0)
    day_portion: DayPortionLiteral = "FULL_DAY"
    notes: str = Field(default="", max_length=500)


class HrmRosterRequestResponse(BaseModel):
    id: int
    monthly_roster_id: int
    user_id: int
    user_name: str
    role_id: Optional[int] = None
    role_name: str = ""
    roster_date: date
    request_kind: str
    holiday_type_id: Optional[int] = None
    holiday_type_name: Optional[str] = None
    holiday_color: Optional[str] = None
    shift_id: Optional[int] = None
    shift_name: Optional[str] = None
    day_portion: str
    status: str
    notes: str = ""


class HrmMyQuotaItem(BaseModel):
    holiday_type_id: int
    holiday_type_name: str
    is_paid: bool
    allow_half_day: bool
    color: str
    monthly_allowed: float
    monthly_used: float
    annual_allowed: float
    annual_used: float
    max_consecutive_days: Optional[int] = None


class HrmPeerInfo(BaseModel):
    id: int
    name: str
    role_id: int
    role_name: str


class HrmMyRosterBundle(BaseModel):
    month_year: str
    monthly_roster: Optional[HrmMonthlyRosterResponse] = None
    role_name: str
    role_id: Optional[int] = None
    monthly_off_allowed: float
    monthly_off_used: float
    annual_leave_allowed: float
    grace_minutes: int = 10
    max_weekly_hours: float = 48.0
    overtime_eligible: bool = True
    quotas: list[HrmMyQuotaItem] = []
    holiday_types: list[HrmHolidayTypeResponse] = []
    shifts: list[HrmShiftResponse] = []
    my_requests: list[HrmRosterRequestResponse] = []
    my_schedule: list[HrmRosterEntryResponse] = []
    team_schedule: list[HrmRosterEntryResponse] = []
    same_role_peers: list[HrmPeerInfo] = []


# ----------------- Mutual Off-Day Swaps -----------------
class HrmOffSwapCreate(BaseModel):
    branch_id: Optional[int] = Field(default=None, gt=0)
    requester_date: date
    target_user_id: int = Field(..., gt=0)
    target_date: date
    reason: str = Field(default="", max_length=500)


class HrmOffSwapRespond(BaseModel):
    action: Literal["ACCEPT", "REJECT"]


class HrmOffSwapReview(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    admin_note: str = Field(default="", max_length=500)


class HrmOffSwapResponse(BaseModel):
    id: int
    branch_id: Optional[int] = None
    role_id: int
    role_name: str
    requester_user_id: int
    requester_user_name: str
    requester_date: date
    target_user_id: int
    target_user_name: str
    target_date: date
    status: str
    reason: str = ""
    admin_note: str = ""
    created_at: Optional[str] = None


# ----------------- Auto-Fill & Gaps -----------------
class HrmGapItem(BaseModel):
    roster_date: date
    shift_id: int
    shift_name: str
    role_id: int
    role_name: str
    required: int
    assigned: int
    gap: int


class HrmConflictItem(BaseModel):
    roster_date: date
    role_id: int
    role_name: str
    message: str
    request_user_names: list[str] = []


class HrmAutoFillResult(BaseModel):
    month_year: str
    assigned_count: int
    approved_off_count: int
    conflicts: list[HrmConflictItem] = []
    gaps: list[HrmGapItem] = []
