from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from app.api.deps import get_db, require_super_admin
from app.models.user import User
from app.schemas.admin import (
    AdminRestaurantBranchLimitUpdate,
    AdminRestaurantCreate,
    AdminRestaurantItem,
    AdminRestaurantResetPassword,
    AdminRestaurantStatusUpdate,
)
from app.schemas.campaign import (
    AdminRestaurantSmsSettingsUpdateRequest,
    AdminSmsQuotaRefillRequest,
    RestaurantSmsSettingsResponse,
)
from app.services.campaign_service import campaign_service
from app.schemas.common import APIResponse, PaginatedData
from app.schemas.dashboard import AdminDashboardStats
from app.services.admin_restaurant_service import AdminRestaurantService
from app.services.dashboard_service import DashboardService

router = APIRouter()
dashboard_service = DashboardService()
admin_restaurant_service = AdminRestaurantService()

@router.get("/dashboard-stats", response_model=APIResponse[AdminDashboardStats])
def get_admin_dashboard_stats(
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    stats = dashboard_service.get_admin_stats(db)
    return APIResponse(data=stats, message="Super admin dashboard stats fetched")

# ---------------------------------------------------------
# Admin Restaurant Management Endpoints
# ---------------------------------------------------------

@router.get("/restaurants", response_model=APIResponse[list[AdminRestaurantItem] | PaginatedData[AdminRestaurantItem]])
def list_restaurants(
    search: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    result = admin_restaurant_service.list_restaurants(db, search=search, skip=skip, limit=limit)
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Restaurants fetched successfully",
        )
    return APIResponse(data=result, message="Restaurants fetched successfully")

@router.post(
    "/restaurants",
    response_model=APIResponse[AdminRestaurantItem],
    status_code=status.HTTP_201_CREATED,
)
def create_restaurant(
    data: AdminRestaurantCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    created = admin_restaurant_service.create_restaurant_with_owner(db, data)
    return APIResponse(
        data=created,
        message="Restaurant and Owner account created successfully",
    )

@router.patch("/restaurants/{restaurant_id}/status", response_model=APIResponse[AdminRestaurantItem])
def toggle_restaurant_status(
    restaurant_id: int,
    data: AdminRestaurantStatusUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    updated = admin_restaurant_service.toggle_restaurant_status(
        db, restaurant_id, data.status
    )
    return APIResponse(
        data=updated,
        message=f"Restaurant {'activated' if data.status == 'ACTIVE' else 'suspended'} successfully",
    )

@router.patch(
    "/restaurants/{restaurant_id}/branch-limit",
    response_model=APIResponse[AdminRestaurantItem],
)
def update_branch_limit(
    restaurant_id: int,
    data: AdminRestaurantBranchLimitUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    updated = admin_restaurant_service.update_branch_limit(
        db, restaurant_id, data.max_branches
    )
    return APIResponse(data=updated, message="Branch limit updated successfully")

@router.post(
    "/restaurants/{restaurant_id}/reset-password",
    response_model=APIResponse[None],
)
def reset_restaurant_password(
    restaurant_id: int,
    data: AdminRestaurantResetPassword,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    msg = admin_restaurant_service.reset_owner_password(
        db, restaurant_id, data.new_password
    )
    return APIResponse(data=None, message=msg)

@router.delete("/restaurants/{restaurant_id}", response_model=APIResponse[None])
def delete_restaurant(
    restaurant_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_super_admin),
):
    admin_restaurant_service.delete_restaurant(db, restaurant_id)
    return APIResponse(data=None, message="Restaurant deleted successfully")


@router.get(
    "/restaurants/{restaurant_id}/sms-settings",
    response_model=APIResponse[RestaurantSmsSettingsResponse],
)
def get_admin_restaurant_sms_settings(
    restaurant_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    data = campaign_service.get_sms_settings(db, current_user, restaurant_id=restaurant_id)
    return APIResponse(success=True, data=data)


@router.put(
    "/restaurants/{restaurant_id}/sms-settings",
    response_model=APIResponse[RestaurantSmsSettingsResponse],
)
def update_admin_restaurant_sms_settings(
    restaurant_id: int,
    payload: AdminRestaurantSmsSettingsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    data = campaign_service.admin_update_sms_settings(db, current_user, restaurant_id, payload)
    return APIResponse(success=True, message="Restaurant SMS mode updated", data=data)


@router.post(
    "/restaurants/{restaurant_id}/sms-settings/refill",
    response_model=APIResponse[RestaurantSmsSettingsResponse],
)
def refill_admin_restaurant_sms_quota(
    restaurant_id: int,
    payload: AdminSmsQuotaRefillRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_super_admin),
):
    data = campaign_service.admin_refill_sms_quota(db, current_user, restaurant_id, payload.units)
    return APIResponse(success=True, message=f"Refilled {payload.units} SMS units", data=data)
