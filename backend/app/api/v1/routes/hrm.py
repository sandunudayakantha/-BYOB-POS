from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_any_permission
from app.api.permissions import HRM_MANAGE
from app.models.user import User
from app.schemas.common import APIResponse, PaginatedData
from app.schemas.hrm import (
    HrmAutoFillResult,
    HrmBulkRosterAssign,
    HrmCopyWeekRequest,
    HrmGapItem,
    HrmHolidayTypeCreate,
    HrmHolidayTypeResponse,
    HrmHolidayTypeUpdate,
    HrmMonthlyRosterResponse,
    HrmMonthlyRosterUpsert,
    HrmMyRosterBundle,
    HrmOffSwapCreate,
    HrmOffSwapRespond,
    HrmOffSwapResponse,
    HrmOffSwapReview,
    HrmRolePolicyResponse,
    HrmRolePolicyUpsert,
    HrmRosterEntryResponse,
    HrmRosterRequestCreate,
    HrmRosterRequestResponse,
    HrmRosterUpsert,
    HrmShiftCreate,
    HrmShiftResponse,
    HrmShiftUpdate,
    HrmStaffingRequirementCreate,
    HrmStaffingRequirementResponse,
    UserLeaveBalanceItem,
)
from app.services.hrm_planning_service import HrmPlanningService
from app.services.hrm_service import HrmService

router = APIRouter()
service = HrmService()
planning_service = HrmPlanningService()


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


# ----------------- Monthly Roster Lifecycle (Admin) -----------------
@router.get("/monthly-rosters", response_model=APIResponse[list[HrmMonthlyRosterResponse]])
def list_monthly_rosters(
    branchId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.list_monthly_rosters(db, current_user, branch_id=branchId),
        message="Monthly rosters retrieved",
    )


@router.put("/monthly-rosters", response_model=APIResponse[HrmMonthlyRosterResponse])
def upsert_monthly_roster(
    payload: HrmMonthlyRosterUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.upsert_monthly_roster(db, current_user, payload),
        message=f"Monthly roster {payload.month_year} set to {payload.status}",
    )


@router.delete("/monthly-rosters/{monthly_roster_id}", response_model=APIResponse[None])
def delete_monthly_roster(
    monthly_roster_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    planning_service.delete_monthly_roster(db, current_user, monthly_roster_id)
    return APIResponse(data=None, message="Monthly roster removed")


@router.get(
    "/monthly-rosters/{monthly_roster_id}/requests",
    response_model=APIResponse[list[HrmRosterRequestResponse]],
)
def list_month_requests(
    monthly_roster_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.list_all_requests_for_month(db, current_user, monthly_roster_id),
        message="Roster requests retrieved",
    )


@router.get(
    "/monthly-rosters/{monthly_roster_id}/gaps",
    response_model=APIResponse[list[HrmGapItem]],
)
def get_month_gaps(
    monthly_roster_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.compute_gaps(db, current_user, monthly_roster_id),
        message="Staffing gaps computed",
    )


@router.post(
    "/monthly-rosters/{monthly_roster_id}/auto-fill",
    response_model=APIResponse[HrmAutoFillResult],
)
def auto_fill_month(
    monthly_roster_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    res = planning_service.auto_fill_month(db, current_user, monthly_roster_id)
    return APIResponse(
        data=res,
        message=f"Auto-filled {res.assigned_count} shift(s), approved {res.approved_off_count} off(s)",
    )


# ----------------- Staffing Requirements (Admin) -----------------
@router.get(
    "/staffing-requirements",
    response_model=APIResponse[list[HrmStaffingRequirementResponse]],
)
def list_staffing_requirements(
    branchId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.list_staffing_requirements(db, current_user, branch_id=branchId),
        message="Staffing requirements retrieved",
    )


@router.post(
    "/staffing-requirements",
    response_model=APIResponse[HrmStaffingRequirementResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_staffing_requirement(
    payload: HrmStaffingRequirementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.create_staffing_requirement(db, current_user, payload),
        message="Staffing requirement saved",
    )


@router.delete("/staffing-requirements/{req_id}", response_model=APIResponse[None])
def delete_staffing_requirement(
    req_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    planning_service.delete_staffing_requirement(db, current_user, req_id)
    return APIResponse(data=None, message="Staffing requirement removed")


# ----------------- Self-Service My Roster (All Staff) -----------------
@router.get("/my-roster/months", response_model=APIResponse[list[HrmMonthlyRosterResponse]])
def list_my_visible_months(
    branchId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.list_visible_months_for_staff(db, current_user, branch_id=branchId),
        message="Available roster months retrieved",
    )


@router.get("/my-roster", response_model=APIResponse[HrmMyRosterBundle])
def get_my_roster(
    month: str = Query(..., pattern=r"^\d{4}-\d{2}$"),
    branchId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.get_my_roster(db, current_user, month, branch_id=branchId),
        message="My roster retrieved",
    )


@router.post(
    "/my-roster/requests",
    response_model=APIResponse[HrmRosterRequestResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_my_roster_request(
    payload: HrmRosterRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.create_my_roster_request(db, current_user, payload),
        message="Roster marking saved",
    )


@router.delete("/my-roster/requests/{req_id}", response_model=APIResponse[None])
def delete_my_roster_request(
    req_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    planning_service.delete_my_roster_request(db, current_user, req_id)
    return APIResponse(data=None, message="Roster marking removed")


# ----------------- Mutual Off-Day Swaps (Same Role) -----------------
@router.get("/swaps", response_model=APIResponse[list[HrmOffSwapResponse]])
def list_my_swaps(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.list_swaps(db, current_user, include_all=False),
        message="Swap requests retrieved",
    )


@router.get("/swaps/all", response_model=APIResponse[list[HrmOffSwapResponse] | PaginatedData[HrmOffSwapResponse]])
def list_all_swaps(
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    result = planning_service.list_swaps(db, current_user, include_all=True, skip=skip, limit=limit)
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="All swap requests retrieved",
        )
    return APIResponse(data=result, message="All swap requests retrieved")


@router.post(
    "/swaps",
    response_model=APIResponse[HrmOffSwapResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_swap_request(
    payload: HrmOffSwapCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.create_swap_request(db, current_user, payload),
        message="Swap request sent to coworker",
    )


@router.post("/swaps/{swap_id}/respond", response_model=APIResponse[HrmOffSwapResponse])
def respond_to_swap(
    swap_id: int,
    payload: HrmOffSwapRespond,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=planning_service.respond_to_swap(db, current_user, swap_id, payload.action),
        message=f"Swap request {payload.action.lower()}ed",
    )


@router.post("/swaps/{swap_id}/review", response_model=APIResponse[HrmOffSwapResponse])
def review_swap(
    swap_id: int,
    payload: HrmOffSwapReview,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(HRM_MANAGE)),
):
    return APIResponse(
        data=planning_service.review_swap_by_admin(
            db, current_user, swap_id, payload.action, payload.admin_note
        ),
        message=f"Swap request {payload.action.lower()}ed",
    )


@router.delete("/swaps/{swap_id}", response_model=APIResponse[None])
def cancel_swap(
    swap_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    planning_service.cancel_swap(db, current_user, swap_id)
    return APIResponse(data=None, message="Swap request cancelled")
