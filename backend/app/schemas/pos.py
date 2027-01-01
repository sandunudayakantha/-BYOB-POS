from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from app.utils.validators import validate_password_strength


# ----------------- Customers -----------------
class CustomerCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: Optional[int] = Field(default=None, gt=0)
    name: str = Field(..., min_length=1, max_length=150)
    phone: str = Field(..., min_length=5, max_length=50)
    notes: Optional[str] = Field(default="", max_length=300)
    sms_opt_in: bool = Field(default=True)


class CustomerUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    phone: Optional[str] = Field(default=None, min_length=5, max_length=50)
    notes: Optional[str] = Field(default=None, max_length=300)
    sms_opt_in: Optional[bool] = None
    is_active: Optional[bool] = None


class CustomerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    branch_id: Optional[int] = None
    name: str
    phone: str
    notes: Optional[str] = ""
    sms_opt_in: bool
    is_active: bool
    created_at: datetime


# ----------------- Print Stations & Routing -----------------
class PrintStationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    code: str = Field(..., min_length=1, max_length=40)
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = Field(default="", max_length=250)
    is_default: bool = Field(default=False)
    is_active: bool = Field(default=True)


class PrintStationUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    code: Optional[str] = Field(default=None, min_length=1, max_length=40)
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=250)
    is_default: Optional[bool] = None
    is_active: Optional[bool] = None


class PrintStationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    branch_id: int
    code: str
    name: str
    description: Optional[str] = ""
    is_default: bool
    is_active: bool


class PrintRoutingAssignRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    print_stations: list[str] = Field(default_factory=list)


# ----------------- Staff / Users Management -----------------
class StaffUserCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=1, max_length=150)
    email: str = Field(..., min_length=2, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="STAFF", min_length=2, max_length=100)
    role_id: Optional[int] = Field(default=None, gt=0)
    branch_ids: list[int] = Field(default_factory=list)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_password_strength(v)

    @model_validator(mode="before")
    @classmethod
    def map_username_to_email(cls, data: any) -> any:
        if isinstance(data, dict) and not data.get("email") and data.get("username"):
            data["email"] = data["username"]
        return data


class StaffUserUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    email: Optional[str] = Field(default=None, min_length=2, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)
    role: Optional[str] = Field(default=None, min_length=2, max_length=100)
    role_id: Optional[int] = Field(default=None, gt=0)
    branch_ids: Optional[list[int]] = None
    status: Optional[Literal["ACTIVE", "SUSPENDED"]] = None

    @field_validator("password")
    @classmethod
    def check_password(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        return validate_password_strength(v)

    @model_validator(mode="before")
    @classmethod
    def map_username_to_email(cls, data: any) -> any:
        if isinstance(data, dict) and not data.get("email") and data.get("username"):
            data["email"] = data["username"]
        return data


class StaffUserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    phone: Optional[str] = None
    role: str
    role_id: Optional[int] = None
    role_name: Optional[str] = None
    branch_ids: list[int] = Field(default_factory=list)
    branch_names: list[str] = Field(default_factory=list)
    status: str
    restaurant_id: Optional[int] = None
    created_at: datetime


class BulkRoleAssignRequest(BaseModel):
    user_ids: list[int] = Field(..., min_length=1)
    role_id: int = Field(..., gt=0)


# ----------------- Discount Approval OTP -----------------
class DiscountApproverResponse(BaseModel):
    id: int
    name: str
    role: str
    masked_phone: str
    source_type: str = "ROLE"
    config_id: Optional[int] = None


class PosOtpApproverConfigCreateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    target_type: Literal["USER", "PHONE"]
    user_id: Optional[int] = Field(default=None, gt=0)
    label: Optional[str] = Field(default="", max_length=120)
    phone: Optional[str] = Field(default="", max_length=50)
    allow_discount: bool = True
    allow_void: bool = True
    allow_reduce_printed: bool = True
    is_active: bool = True


class PosOtpApproverConfigUpdateRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    label: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=50)
    allow_discount: Optional[bool] = None
    allow_void: Optional[bool] = None
    allow_reduce_printed: Optional[bool] = None
    is_active: Optional[bool] = None


class DiscountOtpRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    approver_user_id: Optional[int] = Field(default=None, gt=0)
    approver_config_id: Optional[int] = Field(default=None, gt=0)
    discount_type: Literal["PERCENT", "FIXED"]
    discount_value: Decimal = Field(..., gt=0)
    reason: Optional[str] = Field(default="", max_length=250)


class DiscountOtpVerifyRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    approval_id: int = Field(..., gt=0)
    otp_code: str = Field(..., min_length=4, max_length=10)


class DiscountOtpVerifyResponse(BaseModel):
    approval_id: int
    status: str
    discount_type: str
    discount_value: float
    approved_by_id: Optional[int] = None
    approved_by_name: str


# ----------------- POS Orders (Hold & Checkout) -----------------
class PosOrderItemModifierInput(BaseModel):
    modifier_option_id: int = Field(..., gt=0)
    quantity: int = Field(default=1, gt=0)


class PosOrderItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0)
    notes: Optional[str] = Field(default="", max_length=250)
    modifiers: list[PosOrderItemModifierInput] = Field(default_factory=list)


class PosVoidOrderRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    reason: str = Field(..., min_length=2, max_length=250)
    approval_id: Optional[int] = Field(default=None, gt=0)


class PosHoldOrderRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    order_id: Optional[int] = Field(default=None, gt=0)
    branch_id: int = Field(..., gt=0)
    menu_id: int = Field(..., gt=0)
    customer_id: Optional[int] = Field(default=None, gt=0)
    table_label: Optional[str] = Field(default="", max_length=100)
    business_date: Optional[date] = None
    apply_service_charge: Optional[bool] = None
    reduction_approval_id: Optional[int] = Field(default=None, gt=0)
    reduction_reason: Optional[str] = Field(default="", max_length=250)
    notes: Optional[str] = Field(default="", max_length=500)
    items: list[PosOrderItemInput] = Field(..., min_length=1)


class PosCheckoutRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    order_id: Optional[int] = Field(default=None, gt=0)
    branch_id: int = Field(..., gt=0)
    menu_id: int = Field(..., gt=0)
    customer_id: Optional[int] = Field(default=None, gt=0)
    table_label: Optional[str] = Field(default="", max_length=100)
    payment_method: Literal["CASH", "CARD", "SPLIT"] = "CASH"
    discount_approval_id: Optional[int] = Field(default=None, gt=0)
    reduction_approval_id: Optional[int] = Field(default=None, gt=0)
    reduction_reason: Optional[str] = Field(default="", max_length=250)
    idempotency_key: Optional[str] = Field(default=None, max_length=100)
    business_date: Optional[date] = None
    apply_service_charge: Optional[bool] = None
    notes: Optional[str] = Field(default="", max_length=500)
    items: list[PosOrderItemInput] = Field(..., min_length=1)


class PosOrderItemModifierResponse(BaseModel):
    id: int
    modifier_option_id: Optional[int] = None
    modifier_group_name: str
    modifier_name: str
    unit_price: float
    quantity: int


class PosOrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    product_type: str
    print_station: str
    unit_price: float
    quantity: int
    printed_quantity: int
    pending_print_quantity: int
    notes: str = ""
    modifiers: list[PosOrderItemModifierResponse] = Field(default_factory=list)


class PosOrderResponse(BaseModel):
    id: int
    order_number: str
    branch_id: int
    menu_id: Optional[int] = None
    cashier_id: Optional[int] = None
    customer_id: Optional[int] = None
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    table_label: str = ""
    status: str
    subtotal: float
    discount_type: Optional[str] = None
    discount_value: float
    discount_amount: float
    discount_reason: Optional[str] = None
    discount_approved_by_id: Optional[int] = None
    service_charge_percent: float = 0.0
    service_charge_amount: float = 0.0
    total_amount: float
    payment_method: Optional[str] = None
    business_day_id: Optional[int] = None
    business_date: Optional[date] = None
    notes: str = ""
    paid_at: Optional[datetime] = None
    created_at: datetime
    items: list[PosOrderItemResponse]
    deductions: list[dict] = Field(default_factory=list)


class PosSalesSummaryResponse(BaseModel):
    date_from: date
    date_to: date
    total_orders: int
    held_orders: int
    gross_sales: float
    total_discounts: float
    net_sales: float
    cash_sales: float
    card_sales: float
    food_sales: float
    beverage_sales: float
    orders_skip: int = 0
    orders_limit: Optional[int] = None
    orders: list[PosOrderResponse]


# ----------------- Business Day & EOD Closing -----------------
class BusinessDayOpenRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    business_date: Optional[date] = None
    opening_cash: Decimal = Field(default=Decimal("0.00"), ge=0)


class BusinessDayCloseRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    actual_cash: Optional[Decimal] = Field(default=None, ge=0)
    closing_notes: Optional[str] = Field(default="", max_length=500)
    force_close: bool = Field(default=False)


class BusinessDayResponse(BaseModel):
    id: int
    branch_id: int
    business_date: date
    status: str
    opened_at: datetime
    opened_by_id: Optional[int] = None
    opening_cash: float
    closed_at: Optional[datetime] = None
    closed_by_id: Optional[int] = None
    expected_cash: float
    actual_cash: Optional[float] = None
    cash_variance: Optional[float] = None
    closing_notes: str = ""


class BusinessDayEodSummaryResponse(BaseModel):
    business_day: BusinessDayResponse
    total_orders: int
    held_orders: int
    gross_sales: float
    total_discounts: float
    service_charge_total: float
    net_sales: float
    cash_sales: float
    card_sales: float
    split_sales: float
    expected_cash: float
    actual_cash: Optional[float] = None
    cash_variance: Optional[float] = None
