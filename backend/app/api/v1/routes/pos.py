from datetime import date
from typing import Optional
from fastapi import APIRouter, Body, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_any_permission
from app.api.permissions import FINANCE_MANAGE, POS_ACCESS, PRINT_ROUTING_MANAGE, USERS_MANAGE
from app.core.rate_limit import limiter
from app.models.user import User
from app.schemas.common import APIResponse, PaginatedData
from app.schemas.pos import (
    BulkRoleAssignRequest,
    BusinessDayCloseRequest,
    BusinessDayEodSummaryResponse,
    BusinessDayOpenRequest,
    BusinessDayResponse,
    CustomerCreate,
    CustomerResponse,
    CustomerUpdate,
    DiscountOtpRequest,
    DiscountOtpVerifyRequest,
    PosCheckoutRequest,
    PosHoldOrderRequest,
    PosOrderResponse,
    PosOtpApproverConfigCreateRequest,
    PosOtpApproverConfigUpdateRequest,
    PosSalesSummaryResponse,
    PosVoidOrderRequest,
    PrintRoutingAssignRequest,
    PrintStationCreate,
    PrintStationResponse,
    PrintStationUpdate,
    StaffUserCreate,
    StaffUserResponse,
    StaffUserUpdate,
)
from app.services.pos_service import PosService

router = APIRouter()
service = PosService()


# ----------------- POS Catalog -----------------
@router.get("/catalog", response_model=APIResponse[dict])
def get_pos_catalog(
    branchId: int = Query(..., gt=0),
    menuId: Optional[int] = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    data = service.get_pos_catalog(db, current_user, branchId, menu_id=menuId)
    return APIResponse(data=data, message="POS catalog retrieved")


# ----------------- Customers -----------------
@router.get("/customers", response_model=APIResponse[list[CustomerResponse] | PaginatedData[CustomerResponse]])
def list_customers(
    search: Optional[str] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = service.list_customers(db, current_user, search=search, skip=skip, limit=limit)
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Customers retrieved",
        )
    return APIResponse(data=result, message="Customers retrieved")


@router.post("/customers", response_model=APIResponse[CustomerResponse], status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.create_customer(db, current_user, payload),
        message="Customer saved successfully",
    )


@router.put("/customers/{customer_id}", response_model=APIResponse[CustomerResponse])
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.update_customer(db, current_user, customer_id, payload),
        message="Customer updated successfully",
    )


@router.delete("/customers/{customer_id}", response_model=APIResponse[None])
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    service.delete_customer(db, current_user, customer_id)
    return APIResponse(data=None, message="Customer deleted successfully")


# ----------------- Staff / Users Management -----------------
@router.get("/users", response_model=APIResponse[list[StaffUserResponse] | PaginatedData[StaffUserResponse]])
def list_staff_users(
    search: Optional[str] = Query(default=None),
    roleId: Optional[int] = Query(default=None, gt=0),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    result = service.list_staff_users(
        db, current_user, search=search, role_id=roleId, skip=skip, limit=limit
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Staff users retrieved",
        )
    return APIResponse(data=result, message="Staff users retrieved")


@router.post("/users", response_model=APIResponse[StaffUserResponse], status_code=status.HTTP_201_CREATED)
def create_staff_user(
    payload: StaffUserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.create_staff_user(db, current_user, payload),
        message="User created successfully",
    )


@router.put("/users/{user_id}", response_model=APIResponse[StaffUserResponse])
def update_staff_user(
    user_id: int,
    payload: StaffUserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.update_staff_user(db, current_user, user_id, payload),
        message="User updated successfully",
    )


@router.delete("/users/{user_id}", response_model=APIResponse[None])
def delete_staff_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    service.delete_staff_user(db, current_user, user_id)
    return APIResponse(data=None, message="User deleted successfully")


@router.post("/users/bulk-role", response_model=APIResponse[dict])
def bulk_assign_role(
    payload: BulkRoleAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    res = service.bulk_assign_role(db, current_user, payload.user_ids, payload.role_id)
    return APIResponse(data=res, message=f"Assigned role to {res['updated_count']} user(s)")


# ----------------- Print Stations & Routing -----------------
@router.get("/print-stations", response_model=APIResponse[list[PrintStationResponse]])
def list_print_stations(
    branchId: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.list_print_stations(db, current_user, branchId),
        message="Print stations retrieved",
    )


@router.post("/print-stations", response_model=APIResponse[PrintStationResponse], status_code=status.HTTP_201_CREATED)
def create_print_station(
    payload: PrintStationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    return APIResponse(
        data=service.create_print_station(db, current_user, payload),
        message="Print station created",
    )


@router.put("/print-stations/{station_id}", response_model=APIResponse[PrintStationResponse])
def update_print_station(
    station_id: int,
    payload: PrintStationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    return APIResponse(
        data=service.update_print_station(db, current_user, station_id, payload),
        message="Print station updated",
    )


@router.delete("/print-stations/{station_id}", response_model=APIResponse[None])
def delete_print_station(
    station_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    service.delete_print_station(db, current_user, station_id)
    return APIResponse(data=None, message="Print station deleted")


@router.get("/print-routing", response_model=APIResponse[dict])
def get_print_routing(
    branchId: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    return APIResponse(
        data=service.get_print_routing(db, current_user, branchId),
        message="Print routing retrieved",
    )


@router.put("/print-routing/category/{category_id}", response_model=APIResponse[dict])
def assign_category_print_station(
    category_id: int,
    payload: PrintRoutingAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    return APIResponse(
        data=service.assign_category_print_stations(
            db, current_user, category_id, payload.print_stations
        ),
        message="Category print routing updated",
    )


@router.put("/print-routing/product/{product_id}", response_model=APIResponse[dict])
def assign_product_print_station(
    product_id: int,
    payload: PrintRoutingAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(PRINT_ROUTING_MANAGE)),
):
    return APIResponse(
        data=service.assign_product_print_stations(
            db, current_user, product_id, payload.print_stations
        ),
        message="Product print routing updated",
    )


# ----------------- Discount Approval OTP -----------------
@router.get("/otp-approvers", response_model=APIResponse[dict])
def list_otp_approver_configs(
    branchId: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.list_otp_approver_configs(db, current_user, branchId),
        message="OTP approver configurations retrieved",
    )


@router.post("/otp-approvers", response_model=APIResponse[dict])
def create_otp_approver_config(
    payload: PosOtpApproverConfigCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.create_otp_approver_config(db, current_user, payload),
        message="OTP approver added",
    )


@router.put("/otp-approvers/{config_id}", response_model=APIResponse[dict])
def update_otp_approver_config(
    config_id: int,
    payload: PosOtpApproverConfigUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.update_otp_approver_config(db, current_user, config_id, payload),
        message="OTP approver updated",
    )


@router.delete("/otp-approvers/{config_id}", response_model=APIResponse[dict])
def delete_otp_approver_config(
    config_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.delete_otp_approver_config(db, current_user, config_id),
        message="OTP approver removed",
    )


@router.get("/discount-approvers", response_model=APIResponse[list[dict]])
def list_discount_approvers(
    branchId: int = Query(..., gt=0),
    action: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.list_discount_approvers(db, current_user, branchId, action=action),
        message="Discount approvers retrieved",
    )


@router.post("/discounts/request-otp", response_model=APIResponse[dict])
@limiter.limit("10/minute")
def request_discount_otp(
    request: Request,
    payload: DiscountOtpRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.request_discount_otp(db, current_user, payload),
        message="Discount approval OTP sent via SMS",
    )


@router.post("/discounts/verify-otp", response_model=APIResponse[dict])
@limiter.limit("15/minute")
def verify_discount_otp(
    request: Request,
    payload: DiscountOtpVerifyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return APIResponse(
        data=service.verify_discount_otp(db, current_user, payload),
        message="Discount approval OTP verified",
    )


# ----------------- POS Orders (Hold / Checkout / Sales) -----------------
@router.post("/orders/hold", response_model=APIResponse[PosOrderResponse])
def hold_order(
    payload: PosHoldOrderRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.hold_order(db, current_user, payload),
        message="Bill held successfully",
    )


@router.get("/orders/held", response_model=APIResponse[list[PosOrderResponse]])
def list_held_orders(
    branchId: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.list_held_orders(db, current_user, branchId),
        message="Held bills retrieved",
    )


@router.post("/orders/{order_id}/mark-printed", response_model=APIResponse[PosOrderResponse])
def mark_order_printed(
    order_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.mark_order_printed(db, current_user, order_id),
        message="Order items marked as printed",
    )


@router.post("/orders/{order_id}/void", response_model=APIResponse[PosOrderResponse])
def void_order(
    order_id: int,
    payload: Optional[PosVoidOrderRequest] = Body(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS, FINANCE_MANAGE)),
):
    return APIResponse(
        data=service.void_order(
            db,
            current_user,
            order_id,
            reason=payload.reason if payload else "",
            approval_id=payload.approval_id if payload else None,
        ),
        message="Order voided",
    )


@router.post("/orders/checkout", response_model=APIResponse[PosOrderResponse])
def checkout_order(
    payload: PosCheckoutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.checkout_order(db, current_user, payload),
        message="Order settled and inventory deducted",
    )


@router.get("/orders/voided", response_model=APIResponse[PaginatedData[PosOrderResponse]])
def list_voided_orders(
    branchId: Optional[int] = Query(default=None, gt=0),
    dateFrom: Optional[date] = Query(default=None),
    dateTo: Optional[date] = Query(default=None),
    includeHeld: bool = Query(default=False),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(FINANCE_MANAGE, POS_ACCESS)),
):
    total, items = service.list_voided_orders(
        db,
        current_user,
        branch_id=branchId,
        date_from=dateFrom,
        date_to=dateTo,
        include_held=includeHeld,
        skip=skip,
        limit=limit,
    )
    return APIResponse(
        data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
        message="Voided bills retrieved",
    )


@router.get("/sales", response_model=APIResponse[PosSalesSummaryResponse])
def get_sales_summary(
    branchId: int = Query(..., gt=0),
    dateFrom: Optional[date] = Query(default=None),
    dateTo: Optional[date] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS, FINANCE_MANAGE)),
):
    return APIResponse(
        data=service.get_sales_summary(
            db, current_user, branchId, date_from=dateFrom, date_to=dateTo, skip=skip, limit=limit
        ),
        message="POS sales summary retrieved",
    )


# ----------------- Business Day & EOD Closing -----------------
@router.get("/business-day/current", response_model=APIResponse[Optional[BusinessDayResponse]])
def get_current_business_day(
    branchId: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS, FINANCE_MANAGE)),
):
    return APIResponse(
        data=service.get_current_business_day(db, current_user, branchId),
        message="Current business day retrieved",
    )


@router.post("/business-day/open", response_model=APIResponse[BusinessDayResponse])
def open_business_day(
    payload: BusinessDayOpenRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.open_business_day(db, current_user, payload),
        message="Business day opened",
    )


@router.post("/business-day/close", response_model=APIResponse[BusinessDayEodSummaryResponse])
def close_business_day(
    payload: BusinessDayCloseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS)),
):
    return APIResponse(
        data=service.close_business_day(db, current_user, payload),
        message="Business day closed (EOD)",
    )


@router.get("/business-days", response_model=APIResponse[list[BusinessDayResponse]])
def list_business_days(
    branchId: int = Query(..., gt=0),
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(POS_ACCESS, FINANCE_MANAGE)),
):
    return APIResponse(
        data=service.list_business_days(db, current_user, branchId, limit=limit),
        message="Business day history retrieved",
    )
