from decimal import Decimal
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class ModifierOptionCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=1, max_length=120)
    price_delta: Decimal = Field(default=Decimal("0.00"), ge=0)
    inventory_item_id: Optional[int] = Field(default=None, gt=0)
    uom_id: Optional[int] = Field(default=None, gt=0)
    quantity: Optional[Decimal] = Field(default=None, gt=0)
    wastage_factor_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = Field(default=True)

    @model_validator(mode="after")
    def validate_inventory_link(self):
        if self.inventory_item_id is not None:
            if self.uom_id is None or self.quantity is None:
                raise ValueError(
                    "uom_id and quantity are required when inventory_item_id is set"
                )
        return self


class ModifierOptionUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    price_delta: Optional[Decimal] = Field(default=None, ge=0)
    inventory_item_id: Optional[int] = None
    uom_id: Optional[int] = None
    quantity: Optional[Decimal] = None
    wastage_factor_percent: Optional[Decimal] = Field(default=None, ge=0, le=100)
    sort_order: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class ModifierOptionResponse(BaseModel):
    id: int
    modifier_group_id: int
    name: str
    price_delta: float
    inventory_item_id: Optional[int] = None
    inventory_item_name: Optional[str] = None
    uom_id: Optional[int] = None
    uom_symbol: Optional[str] = None
    quantity: Optional[float] = None
    wastage_factor_percent: float = 0.0
    sort_order: int = 0
    is_active: bool = True


class ModifierGroupCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    branch_id: int = Field(..., gt=0)
    name: str = Field(..., min_length=1, max_length=120)
    selection_type: Literal["SINGLE", "MULTIPLE"] = "MULTIPLE"
    min_select: int = Field(default=0, ge=0)
    max_select: Optional[int] = Field(default=None, ge=1)
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = Field(default=True)
    options: list[ModifierOptionCreate] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_bounds(self):
        if self.selection_type == "SINGLE":
            if self.min_select > 1:
                raise ValueError("min_select cannot exceed 1 for SINGLE selection groups")
            self.max_select = 1
        elif self.max_select is not None and self.min_select > self.max_select:
            raise ValueError("min_select cannot be greater than max_select")
        return self


class ModifierGroupUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    selection_type: Optional[Literal["SINGLE", "MULTIPLE"]] = None
    min_select: Optional[int] = Field(default=None, ge=0)
    max_select: Optional[int] = None
    sort_order: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class ModifierGroupResponse(BaseModel):
    id: int
    restaurant_id: int
    branch_id: int
    name: str
    selection_type: str
    min_select: int
    max_select: Optional[int] = None
    sort_order: int
    is_active: bool
    options: list[ModifierOptionResponse] = Field(default_factory=list)
    linked_product_ids: list[int] = Field(default_factory=list)


class ProductModifierAssignRequest(BaseModel):
    modifier_group_ids: list[int] = Field(default_factory=list)
