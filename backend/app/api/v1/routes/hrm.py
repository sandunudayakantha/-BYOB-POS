from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_any_permission
from app.api.permissions import HRM_MANAGE
from app.models.user import User
from app.schemas.common import APIResponse
from app.schemas.hrm import (
    HrmBulkRosterAssign,
    HrmCopyWeekRequest,
    HrmHolidayTypeCreate,
    HrmHolidayTypeResponse,
    HrmHolidayTypeUpdate,
    HrmRolePolicyResponse,
    HrmRolePolicyUpsert,
    HrmRosterEntryResponse,
    HrmRosterUpsert,
    HrmShiftCreate,
    HrmShiftResponse,
    HrmShiftUpdate,
    UserLeaveBalanceItem,
)
from app.services.hrm_service import HrmService

router = APIRouter()
service = HrmService()


# ----------------- Shifts -----------------
@router.get("/shifts", response_model=APIResponse[list[HrmShiftResponse]])
def list_shifts(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.list_shifts(db, current_user), message="Shifts retrieved")


@router.post("/shifts", response_model=APIResponse[HrmShiftResponse], status_code=status.HTTP_201_CREATED)
def create_shift(
    payload: HrmShiftCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.create_shift(db, current_user, payload), message="Shift created")


@router.patch("/shifts/{shift_id}", response_model=APIResponse[HrmShiftResponse])
def update_shift(
    shift_id: int,
    payload: HrmShiftUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.update_shift(db, current_user, shift_id, payload), message="Shift updated")


@router.delete("/shifts/{shift_id}", response_model=APIResponse[None])
def delete_shift(
    shift_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    service.delete_shift(db, current_user, shift_id)
    return APIResponse(data=None, message="Shift deleted")


# ----------------- Holiday Types -----------------
@router.get("/holiday-types", response_model=APIResponse[list[HrmHolidayTypeResponse]])
def list_holiday_types(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    rows = service.list_holiday_types(db, current_user)
    return APIResponse(
        data=[HrmHolidayTypeResponse.model_validate(r) for r in rows],
        message="Holiday types retrieved",
    )


@router.post("/holiday-types", response_model=APIResponse[HrmHolidayTypeResponse], status_code=status.HTTP_201_CREATED)
def create_holiday_type(
    payload: HrmHolidayTypeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    row = service.create_holiday_type(db, current_user, payload)
    return APIResponse(data=HrmHolidayTypeResponse.model_validate(row), message="Holiday type created")


@router.patch("/holiday-types/{holiday_id}", response_model=APIResponse[HrmHolidayTypeResponse])
def update_holiday_type(
    holiday_id: int,
    payload: HrmHolidayTypeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    row = service.update_holiday_type(db, current_user, holiday_id, payload)
    return APIResponse(data=HrmHolidayTypeResponse.model_validate(row), message="Holiday type updated")


@router.delete("/holiday-types/{holiday_id}", response_model=APIResponse[None])
def delete_holiday_type(
    holiday_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    service.delete_holiday_type(db, current_user, holiday_id)
    return APIResponse(data=None, message="Holiday type deleted")


# ----------------- Role Policies (Off-Days & Default Shifts) -----------------
@router.get("/role-policies", response_model=APIResponse[list[HrmRolePolicyResponse]])
def list_role_policies(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.list_role_policies(db, current_user), message="Role policies retrieved")


@router.put("/role-policies", response_model=APIResponse[HrmRolePolicyResponse])
def upsert_role_policy(
    payload: HrmRolePolicyUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.upsert_role_policy(db, current_user, payload), message="Role policy saved")


# ----------------- Roster & Leave Balances -----------------
@router.get("/roster", response_model=APIResponse[list[HrmRosterEntryResponse]])
def list_roster(
    startDate: date = Query(...),
    endDate: date = Query(...),
    userId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=service.list_roster(db, current_user, startDate, endDate, user_id=userId),
        message="Roster retrieved",
    )


@router.put("/roster", response_model=APIResponse[HrmRosterEntryResponse])
def upsert_roster_entry(
    payload: HrmRosterUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(data=service.upsert_roster_entry(db, current_user, payload), message="Roster updated")


@router.post("/roster/bulk", response_model=APIResponse[dict])
def bulk_assign_roster(
    payload: HrmBulkRosterAssign,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    res = service.bulk_assign_roster(db, current_user, payload)
    return APIResponse(data=res, message=f"Updated {res['updated_count']} roster slot(s)")


@router.post("/roster/copy-week", response_model=APIResponse[dict])
def copy_week_roster(
    payload: HrmCopyWeekRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    res = service.copy_week_roster(db, current_user, payload)
    return APIResponse(data=res, message=f"Copied {res['copied_count']} roster slot(s)")


@router.delete("/roster/{entry_id}", response_model=APIResponse[None])
def delete_roster_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    service.delete_roster_entry(db, current_user, entry_id)
    return APIResponse(data=None, message="Roster entry removed")


@router.get("/leave-balances", response_model=APIResponse[list[UserLeaveBalanceItem]])
def get_leave_balances(
    monthDate: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=service.get_leave_balances(db, current_user, month_date=monthDate),
        message="Leave balances retrieved",
    )
