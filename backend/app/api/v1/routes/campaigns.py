from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.api.deps import get_db
from app.api.route_guards import require_campaigns_manage
from app.models.user import User
from app.schemas.campaign import (
    CampaignAudienceCustomerResponse,
    RestaurantSmsSettingsResponse,
    RestaurantSmsSettingsUpdateRequest,
    SmsBalanceResponse,
    SmsCampaignCreateRequest,
    SmsCampaignDetailResponse,
    SmsCampaignResponse,
)
from app.schemas.common import APIResponse, PaginatedData
from app.services.campaign_service import campaign_service

router = APIRouter()


@router.get("/settings", response_model=APIResponse[RestaurantSmsSettingsResponse])
def get_sms_settings(
    restaurant_id: int | None = Query(default=None, alias="restaurantId", gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.get_sms_settings(db, current_user, restaurant_id=restaurant_id)
    return APIResponse(success=True, data=data)


@router.put("/settings", response_model=APIResponse[RestaurantSmsSettingsResponse])
def update_sms_settings(
    payload: RestaurantSmsSettingsUpdateRequest,
    restaurant_id: int | None = Query(default=None, alias="restaurantId", gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.update_sms_settings(db, current_user, payload, restaurant_id=restaurant_id)
    return APIResponse(success=True, message="SMS settings saved", data=data)


@router.get("/balance", response_model=APIResponse[SmsBalanceResponse])
def get_sms_balance(
    restaurant_id: int | None = Query(default=None, alias="restaurantId", gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.get_balance(db, current_user, restaurant_id=restaurant_id)
    return APIResponse(success=True, data=data)


@router.get("/audience", response_model=APIResponse[PaginatedData[CampaignAudienceCustomerResponse]])
def list_campaign_audience(
    branch_id: int = Query(..., alias="branchId", gt=0),
    search: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.list_audience(db, current_user, branch_id, search=search, skip=skip, limit=limit)
    return APIResponse(success=True, data=data)


@router.get("", response_model=APIResponse[PaginatedData[SmsCampaignResponse]])
def list_campaigns(
    branch_id: int = Query(..., alias="branchId", gt=0),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.list_campaigns(db, current_user, branch_id, skip=skip, limit=limit)
    return APIResponse(success=True, data=data)


@router.post("", response_model=APIResponse[SmsCampaignDetailResponse])
def create_campaign(
    payload: SmsCampaignCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.create_campaign(db, current_user, payload)
    msg = "Campaign sent" if payload.send_now else "Campaign saved as draft"
    return APIResponse(success=True, message=msg, data=data)


@router.get("/{campaign_id}", response_model=APIResponse[SmsCampaignDetailResponse])
def get_campaign_detail(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.get_campaign_detail(db, current_user, campaign_id)
    return APIResponse(success=True, data=data)


@router.post("/{campaign_id}/send", response_model=APIResponse[SmsCampaignDetailResponse])
def send_campaign(
    campaign_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_campaigns_manage),
):
    data = campaign_service.send_campaign(db, current_user, campaign_id)
    return APIResponse(success=True, message="Campaign dispatch finished", data=data)
