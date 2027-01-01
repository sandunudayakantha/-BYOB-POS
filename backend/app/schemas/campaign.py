from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field


class SmsBalanceResponse(BaseModel):
    configured: bool
    remaining_units: Optional[str] = None
    sender_id: str = ""
    mode: str = "unconfigured"  # tenant | platform_fallback | unconfigured
    error: Optional[str] = None
    raw: Optional[Any] = None


class RestaurantSmsSettingsResponse(BaseModel):
    restaurant_id: int
    sms_provider: str = "TEXTLK"
    sms_mode: str = "TENANT"  # TENANT | PLATFORM
    sms_sender_id: str = ""
    has_api_token: bool = False
    masked_api_token: str = ""
    allow_platform_sms_fallback: bool = False
    platform_sms_quota: int = 0
    platform_sms_used: int = 0
    mode: str = "unconfigured"  # tenant | platform_managed | platform_fallback | unconfigured


class RestaurantSmsSettingsUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    sms_sender_id: str = Field(default="", max_length=30)
    sms_api_token: Optional[str] = Field(default=None, max_length=500)
    clear_api_token: bool = Field(default=False)
    allow_platform_sms_fallback: Optional[bool] = None


class AdminRestaurantSmsSettingsUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    sms_mode: str = Field(..., pattern="^(TENANT|PLATFORM)$")
    sms_sender_id: str = Field(default="", max_length=30)
    allow_platform_sms_fallback: bool = Field(default=False)


class AdminSmsQuotaRefillRequest(BaseModel):
    units: int = Field(..., gt=0, le=1_000_000)


class CampaignAudienceCustomerResponse(BaseModel):
    id: int
    name: str
    phone: str
    normalized_phone: Optional[str] = None
    sms_opt_in: bool
    is_active: bool


class SmsCampaignCreateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    name: str = Field(..., min_length=1, max_length=150)
    message: str = Field(..., min_length=1, max_length=918)
    send_to_all_opted_in: bool = Field(default=False)
    customer_ids: list[int] = Field(default_factory=list)
    send_now: bool = Field(default=True)


class SmsCampaignRecipientResponse(BaseModel):
    id: int
    customer_id: Optional[int] = None
    customer_name: str
    phone: str
    status: str
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None
    sent_at: Optional[datetime] = None


class SmsCampaignResponse(BaseModel):
    id: int
    branch_id: int
    name: str
    message: str
    sender_id: str = ""
    status: str
    recipient_count: int
    sent_count: int
    failed_count: int
    created_by_id: Optional[int] = None
    sent_at: Optional[datetime] = None
    created_at: datetime


class SmsCampaignDetailResponse(SmsCampaignResponse):
    recipients: list[SmsCampaignRecipientResponse] = Field(default_factory=list)
