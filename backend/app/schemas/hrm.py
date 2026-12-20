from datetime import date, time
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


# ----------------- Shifts -----------------
class HrmShiftCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: Optional[int] = Field(default=None, gt=0)
    name: str = Field(..., min_length=1, max_length=100)
    start_time: time
    end_time: time
    break_minutes: int = Field(default=0, ge=0, le=300)
    color: str = Field(default="#3B82F6", max_length=30)
    is_active: bool = True


class HrmShiftUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: Optional[int] = Field(default=None, gt=0)
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    break_minutes: Optional[int] = Field(default=None, ge=0, le=300)
    color: Optional[str] = Field(default=None, max_length=30)
    is_active: Optional[bool] = None


class HrmShiftResponse(BaseModel):
    id: int
    restaurant_id: int
    branch_id: Optional[int] = None
    name: str
    start_time: str
    end_time: str
    break_minutes: int
    color: str
    is_active: bool


# ----------------- Role Off-Day & Default Shift Policies -----------------
class HrmRolePolicyUpsert(BaseModel):
    role_id: int = Field(..., gt=0)
    monthly_off_days: float = Field(default=4.0, ge=0, le=31)
    annual_leave_days: float = Field(default=14.0, ge=0, le=365)
    default_shift_id: Optional[int] = Field(default=None, gt=0)


class HrmRolePolicyResponse(BaseModel):
    id: Optional[int] = None
    role_id: int
    role_name: str
    monthly_off_days: float
    annual_leave_days: float
    default_shift_id: Optional[int] = None
    default_shift_name: Optional[str] = None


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
