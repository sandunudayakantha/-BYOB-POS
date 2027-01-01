from datetime import date, datetime, time
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator
from app.utils.validators import validate_safe_url

SpaceTypeLiteral = Literal["FLOOR", "AREA", "ROOM", "VIP_ROOM", "TABLE", "OUTDOOR", "LOUNGE"]
SpaceOptionTypeLiteral = Literal["CONDITION", "FUNCTION"]
BookingStatusLiteral = Literal["CONFIRMED", "CHECKED_IN", "COMPLETED", "CANCELLED", "NO_SHOW"]


def _validate_image_urls(urls: list[str]) -> list[str]:
    if len(urls) > 10:
        raise ValueError("Maximum 10 image URLs are allowed per space")
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in urls:
        u = (raw or "").strip()
        if not u:
            continue
        validated = validate_safe_url(u)
        if validated and validated not in seen:
            seen.add(validated)
            cleaned.append(validated)
    return cleaned


class SpaceOptionCreate(BaseModel):
    option_type: SpaceOptionTypeLiteral
    name: str = Field(..., min_length=1, max_length=80)


class SpaceOptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    option_type: str
    name: str
    is_active: bool


class VenueSpaceCreate(BaseModel):
    branch_id: int = Field(..., gt=0)
    parent_id: Optional[int] = Field(default=None, gt=0)
    name: str = Field(..., min_length=1, max_length=120)
    space_type: SpaceTypeLiteral = "VIP_ROOM"
    capacity: int = Field(default=4, ge=1, le=500)
    condition: str = Field(default="AC", min_length=1, max_length=60)
    features: list[str] = Field(default_factory=list)
    images: list[str] = Field(default_factory=list)
    minimum_spend: float = Field(default=0.0, ge=0)
    description: str = Field(default="", max_length=500)
    is_active: bool = True

    @field_validator("images")
    @classmethod
    def check_images(cls, v: list[str]) -> list[str]:
        return _validate_image_urls(v)


class VenueSpaceUpdate(BaseModel):
    parent_id: Optional[int] = Field(default=None, gt=0)
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    space_type: Optional[SpaceTypeLiteral] = None
    capacity: Optional[int] = Field(default=None, ge=1, le=500)
    condition: Optional[str] = Field(default=None, min_length=1, max_length=60)
    features: Optional[list[str]] = None
    images: Optional[list[str]] = None
    minimum_spend: Optional[float] = Field(default=None, ge=0)
    description: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None

    @field_validator("images")
    @classmethod
    def check_images(cls, v: Optional[list[str]]) -> Optional[list[str]]:
        if v is None:
            return v
        return _validate_image_urls(v)


class VenueSpaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    branch_id: int
    parent_id: Optional[int] = None
    name: str
    space_type: str
    capacity: int
    condition: str
    features: list[str]
    images: list[str] = Field(default_factory=list)
    minimum_spend: float
    description: str
    is_active: bool
    parent_name: Optional[str] = None
    breadcrumb: Optional[str] = None


class VenueSpaceTreeNode(VenueSpaceResponse):
    children: list["VenueSpaceTreeNode"] = Field(default_factory=list)


class VenueBookingCreate(BaseModel):
    branch_id: int = Field(..., gt=0)
    space_id: int = Field(..., gt=0)
    customer_id: Optional[int] = Field(default=None, gt=0)
    customer_name: str = Field(..., min_length=1, max_length=150)
    customer_phone: str = Field(..., min_length=4, max_length=40)
    guest_count: int = Field(default=2, ge=1, le=500)
    booking_date: date
    start_time: time
    end_time: time
    advance_paid: float = Field(default=0.0, ge=0)
    advance_payment_method: Optional[Literal["CASH", "CARD", "BANK_TRANSFER"]] = "CASH"
    notes: str = Field(default="", max_length=1000)


class VenueBookingUpdate(BaseModel):
    space_id: Optional[int] = Field(default=None, gt=0)
    customer_name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    customer_phone: Optional[str] = Field(default=None, min_length=4, max_length=40)
    guest_count: Optional[int] = Field(default=None, ge=1, le=500)
    booking_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    status: Optional[BookingStatusLiteral] = None
    advance_paid: Optional[float] = Field(default=None, ge=0)
    advance_payment_method: Optional[Literal["CASH", "CARD", "BANK_TRANSFER"]] = None
    notes: Optional[str] = Field(default=None, max_length=1000)


class VenueBookingResponse(BaseModel):
    id: int
    booking_code: str
    restaurant_id: int
    branch_id: int
    space_id: int
    space_name: str
    space_type: str
    space_capacity: int
    space_condition: str
    space_features: list[str]
    customer_id: Optional[int] = None
    customer_name: str
    customer_phone: str
    guest_count: int
    booking_date: date
    start_time: str
    end_time: str
    status: str
    advance_paid: float
    advance_payment_method: Optional[str] = None
    notes: str
    created_by_name: Optional[str] = None
    created_at: datetime


class SpaceAvailabilityResponse(BaseModel):
    space: VenueSpaceResponse
    is_available: bool
    conflicting_bookings: list[VenueBookingResponse]
