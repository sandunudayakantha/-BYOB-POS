from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

PaymentMethodLiteral = Literal["CASH", "CARD", "BANK_TRANSFER", "CHEQUE", "CREDIT"]
PaymentStatusLiteral = Literal["PAID", "PARTIAL", "UNPAID", "PENDING", "BOUNCED"]


class FinanceCategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    entry_type: Literal["INCOME", "EXPENSE"]


class FinanceCategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    name: str
    entry_type: str
    is_active: bool


class FinanceEntryCreate(BaseModel):
    branch_id: Optional[int] = Field(default=None, gt=0)
    category_id: int = Field(..., gt=0)
    entry_type: Literal["INCOME", "EXPENSE"]
    title: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(..., gt=0)
    payment_method: PaymentMethodLiteral = "CASH"
    entry_date: date
    due_date: Optional[date] = None
    cheque_no: str = Field(default="", max_length=100)
    reference_no: str = Field(default="", max_length=100)
    notes: str = Field(default="", max_length=1000)


class FinanceEntryUpdate(BaseModel):
    branch_id: Optional[int] = Field(default=None, gt=0)
    category_id: Optional[int] = Field(default=None, gt=0)
    entry_type: Optional[Literal["INCOME", "EXPENSE"]] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    amount: Optional[float] = Field(default=None, gt=0)
    payment_method: Optional[PaymentMethodLiteral] = None
    entry_date: Optional[date] = None
    due_date: Optional[date] = None
    cheque_no: Optional[str] = Field(default=None, max_length=100)
    reference_no: Optional[str] = Field(default=None, max_length=100)
    notes: Optional[str] = Field(default=None, max_length=1000)


class FinanceSettleRequest(BaseModel):
    settled_method: Literal["CASH", "CARD", "BANK_TRANSFER", "CHEQUE"] = "CASH"
    amount: Optional[float] = Field(default=None, gt=0)
    action: Literal["PAY", "BOUNCE"] = "PAY"
    reference_no: str = Field(default="", max_length=100)
    notes: str = Field(default="", max_length=300)


class FinanceEntryResponse(BaseModel):
    id: int
    restaurant_id: int
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None
    category_id: int
    category_name: str
    entry_type: str
    title: str
    amount: float
    amount_paid: float
    remaining_amount: float
    payment_method: str
    payment_status: str
    entry_date: date
    due_date: Optional[date] = None
    cheque_no: str
    paid_at: Optional[datetime] = None
    settled_method: Optional[str] = None
    source_type: str
    source_id: Optional[int] = None
    reference_no: str
    notes: str
    created_by_name: Optional[str] = None
    created_at: datetime


class CategoryBreakdownItem(BaseModel):
    category_id: int
    category_name: str
    entry_type: str
    total_amount: float
    count: int


class DailyProfitPoint(BaseModel):
    date: str
    pos_sales: float
    other_income: float
    total_revenue: float
    cogs: float
    expenses: float
    net_profit: float


class ProfitReportResponse(BaseModel):
    date_from: date
    date_to: date
    branch_id: Optional[int] = None
    total_orders: int
    pos_gross_sales: float
    pos_discounts: float
    pos_service_charges: float = 0.0
    pos_net_sales: float
    food_sales: float
    beverage_sales: float
    other_income: float
    total_revenue: float
    cogs: float
    stock_purchases: float
    inventory_purchases: float
    gross_profit: float
    gross_margin_percent: float
    operating_expenses: float
    total_expenses: float
    net_profit: float
    net_margin_percent: float
    cash_sales: float
    card_sales: float
    cash_other_income: float
    cash_expenses: float
    net_cash_flow: float
    outstanding_payables: float
    pending_cheques: float
    overdue_payables: float
    due_soon_payables: float
    bounced_cheques: float
    expense_breakdown: list[CategoryBreakdownItem]
    income_breakdown: list[CategoryBreakdownItem]
    daily_series: list[DailyProfitPoint]
