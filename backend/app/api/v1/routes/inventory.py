from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from app.api.deps import get_db
from app.api.route_guards import require_inventory_manage
from app.core.exceptions import BadRequestException
from app.models.user import User
from app.schemas.common import APIResponse, PaginatedData
from app.schemas.inventory import (
    BarDispenseRuleCreate,
    BarDispenseRuleGenerateItemsRequest,
    BarDispenseRuleResponse,
    BarDispenseRuleUpdate,
    InventoryItemCreate,
    InventoryItemResponse,
    InventoryItemUpdate,
    KitchenPrepBatchCreate,
    KitchenPrepBatchResponse,
    KitchenPrepDefinitionCreate,
    KitchenPrepDefinitionResponse,
    KitchenPrepDefinitionUpdate,
    ProductRecipeItemResponse,
    ProductRecipeSaveRequest,
    RawInventoryBatchCreate,
    RawInventoryBatchResponse,
    SupplierCreate,
    SupplierResponse,
    SupplierUpdate,
    UnitOfMeasureCreate,
    UnitOfMeasureResponse,
)
from app.services.inventory_service import InventoryService
from app.services.tenant_resolver import resolve_tenant_restaurant_id, verify_branch_access

router = APIRouter()
inventory_service = InventoryService()


# ----------------- Units of Measure (UOM) -----------------
@router.get("/uoms", response_model=APIResponse[list[UnitOfMeasureResponse]])
def get_uoms(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    if not restaurant_id:
        return APIResponse(data=[], message="No tenant restaurant resolved")
    uoms = inventory_service.list_uoms(db, restaurant_id)
    return APIResponse(data=uoms, message="Units of measure loaded")


@router.post("/uoms", response_model=APIResponse[UnitOfMeasureResponse], status_code=status.HTTP_201_CREATED)
def create_uom(
    payload: UnitOfMeasureCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    if not restaurant_id:
        raise BadRequestException("Could not resolve restaurant for user")
    uom = inventory_service.create_uom(db, restaurant_id, payload)
    return APIResponse(data=uom, message="Unit of measure created successfully")


# ----------------- Suppliers -----------------
@router.get("/suppliers", response_model=APIResponse[list[SupplierResponse]])
def get_suppliers(
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    suppliers = inventory_service.list_suppliers(db, branchId)
    return APIResponse(data=suppliers, message="Suppliers loaded")


@router.post("/suppliers", response_model=APIResponse[SupplierResponse], status_code=status.HTTP_201_CREATED)
def create_supplier(
    payload: SupplierCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    branch = verify_branch_access(db, current_user, branchId)
    supplier = inventory_service.create_supplier(db, branch.restaurant_id, branchId, payload)
    return APIResponse(data=supplier, message="Supplier added successfully")


@router.put("/suppliers/{supplier_id}", response_model=APIResponse[SupplierResponse])
def update_supplier(
    supplier_id: int,
    payload: SupplierUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    supplier = inventory_service.update_supplier(
        db,
        supplier_id,
        payload,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=supplier, message="Supplier updated successfully")


@router.delete("/suppliers/{supplier_id}", response_model=APIResponse[None])
def delete_supplier(
    supplier_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    inventory_service.delete_supplier(
        db,
        supplier_id,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=None, message="Supplier deleted successfully")


# ----------------- Inventory Items -----------------
@router.get("/items", response_model=APIResponse[list[InventoryItemResponse] | PaginatedData[InventoryItemResponse]])
def get_inventory_items(
    branchId: int = Query(...),
    itemType: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    excludePrepared: bool = Query(False),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    result = inventory_service.list_inventory_items(
        db,
        branchId,
        item_type=itemType,
        search=search,
        exclude_prepared=excludePrepared,
        skip=skip,
        limit=limit,
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Inventory items loaded",
        )
    return APIResponse(data=result, message="Inventory items loaded")


@router.post("/items", response_model=APIResponse[InventoryItemResponse], status_code=status.HTTP_201_CREATED)
def create_inventory_item(
    payload: InventoryItemCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    branch = verify_branch_access(db, current_user, branchId)
    item = inventory_service.create_inventory_item(db, branch.restaurant_id, branchId, payload)
    return APIResponse(data=item, message="Inventory item added successfully")


@router.put("/items/{item_id}", response_model=APIResponse[InventoryItemResponse])
def update_inventory_item(
    item_id: int,
    payload: InventoryItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    item = inventory_service.update_inventory_item(
        db,
        item_id,
        payload,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=item, message="Inventory item updated successfully")


@router.delete("/items/{item_id}", response_model=APIResponse[None])
def delete_inventory_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    inventory_service.delete_inventory_item(
        db,
        item_id,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=None, message="Inventory item deleted successfully")


# ----------------- Raw Inventory Batches -----------------
@router.post("/items/{item_id}/batches", response_model=APIResponse[RawInventoryBatchResponse], status_code=status.HTTP_201_CREATED)
def add_item_stock_batch(
    item_id: int,
    payload: RawInventoryBatchCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    batch = inventory_service.add_stock_batch(db, branchId, item_id, payload)
    return APIResponse(
        data={
            "id": batch.id,
            "inventory_item_id": batch.inventory_item_id,
            "branch_id": batch.branch_id,
            "supplier_id": batch.supplier_id,
            "supplier_name": batch.supplier.name if batch.supplier else None,
            "batch_number": batch.batch_number,
            "quantity_received": batch.quantity_received,
            "quantity_remaining": batch.quantity_remaining,
            "unit_cost": batch.unit_cost,
            "received_date": batch.received_date.isoformat() if batch.received_date else "",
            "expiry_date": batch.expiry_date.isoformat() if batch.expiry_date else None,
            "status": batch.status,
            "notes": batch.notes or "",
            "created_at": batch.created_at.isoformat() if batch.created_at else "",
        },
        message="Stock batch inwarded successfully"
    )


@router.get("/items/{item_id}/batches", response_model=APIResponse[list[RawInventoryBatchResponse] | PaginatedData[RawInventoryBatchResponse]])
def get_item_batches(
    item_id: int,
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    result = inventory_service.list_item_batches(
        db,
        item_id,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
        skip=skip,
        limit=limit,
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Batches loaded successfully",
        )
    return APIResponse(data=result, message="Batches loaded successfully")


# ----------------- Kitchen Prep Definitions -----------------
@router.get("/preps/definitions", response_model=APIResponse[list[KitchenPrepDefinitionResponse] | PaginatedData[KitchenPrepDefinitionResponse]])
def get_prep_definitions(
    branchId: int = Query(...),
    rawItemId: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    result = inventory_service.list_prep_definitions(
        db,
        branchId,
        raw_item_id=rawItemId,
        search=search,
        skip=skip,
        limit=limit,
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Kitchen prep definitions loaded",
        )
    return APIResponse(data=result, message="Kitchen prep definitions loaded")


@router.post("/preps/definitions", response_model=APIResponse[KitchenPrepDefinitionResponse], status_code=status.HTTP_201_CREATED)
def create_prep_definition(
    payload: KitchenPrepDefinitionCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    branch = verify_branch_access(db, current_user, branchId)
    prep = inventory_service.create_prep_definition(db, branch.restaurant_id, branchId, payload)
    return APIResponse(data=prep, message="Kitchen prep definition created successfully")


@router.put("/preps/definitions/{prep_id}", response_model=APIResponse[KitchenPrepDefinitionResponse])
def update_prep_definition(
    prep_id: int,
    payload: KitchenPrepDefinitionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    prep = inventory_service.update_prep_definition(
        db,
        prep_id,
        payload,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=prep, message="Kitchen prep definition updated successfully")


@router.delete("/preps/definitions/{prep_id}", response_model=APIResponse[None])
def delete_prep_definition(
    prep_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    inventory_service.delete_prep_definition(
        db,
        prep_id,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=None, message="Kitchen prep definition deleted successfully")


@router.get(
    "/preps/batches",
    response_model=APIResponse[list[KitchenPrepBatchResponse] | PaginatedData[KitchenPrepBatchResponse]],
)
def get_prep_batches(
    branchId: int = Query(...),
    rawItemId: int | None = Query(None),
    prepDefinitionId: int | None = Query(None),
    search: str | None = Query(None),
    onlyWastage: bool = Query(False),
    page: int | None = Query(None, ge=1),
    limit: int | None = Query(None, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    if page is not None:
        lim = limit or 20
        skip = (page - 1) * lim
        total, items = inventory_service.list_prep_batches_paginated(
            db,
            branchId,
            raw_item_id=rawItemId,
            prep_definition_id=prepDefinitionId,
            search=search,
            only_wastage=onlyWastage,
            skip=skip,
            limit=lim,
        )
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=lim),
            message="Kitchen prep batches loaded",
        )

    batches = inventory_service.list_prep_batches(
        db,
        branchId,
        raw_item_id=rawItemId,
        prep_definition_id=prepDefinitionId,
        search=search,
        only_wastage=onlyWastage,
    )
    return APIResponse(data=batches, message="Kitchen prep batches loaded")


@router.post("/preps/batches", response_model=APIResponse[KitchenPrepBatchResponse], status_code=status.HTTP_201_CREATED)
def log_prep_batch(
    payload: KitchenPrepBatchCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    batch = inventory_service.log_prep_batch(db, branchId, current_user.id, payload)
    return APIResponse(
        data={
            "id": batch.id,
            "prep_definition_id": batch.prep_definition_id,
            "prep_definition_name": batch.prep_definition.name if batch.prep_definition else None,
            "branch_id": batch.branch_id,
            "prepared_by_user_id": batch.prepared_by_user_id,
            "prepared_by_name": batch.prepared_by.name if batch.prepared_by else "Staff",
            "raw_input_quantity": batch.raw_input_quantity,
            "actual_yield_quantity": batch.actual_yield_quantity,
            "wastage_quantity": batch.wastage_quantity,
            "wastage_reason": batch.wastage_reason or "",
            "prep_image_url": batch.prep_image_url or "",
            "wastage_image_url": batch.wastage_image_url or "",
            "calculated_unit_cost": batch.calculated_unit_cost,
            "status": batch.status,
            "created_at": batch.created_at.isoformat() if batch.created_at else "",
        },
        message="Kitchen prep batch logged and stock updated"
    )


# ----------------- Product Recipes & Costing -----------------
@router.get("/recipes/products/{product_id}", response_model=APIResponse[list[ProductRecipeItemResponse]])
def get_product_recipe(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    recipe = inventory_service.get_product_recipe(
        db,
        product_id,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=recipe, message="Product recipe retrieved")


@router.post("/recipes/products/{product_id}", response_model=APIResponse[list[ProductRecipeItemResponse]])
def save_product_recipe(
    product_id: int,
    payload: ProductRecipeSaveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    restaurant_id = resolve_tenant_restaurant_id(db, current_user)
    recipe = inventory_service.save_product_recipe(
        db,
        product_id,
        payload,
        restaurant_id=restaurant_id,
        is_super_admin=(current_user.role == "SUPER_ADMIN"),
    )
    return APIResponse(data=recipe, message="Product recipe and food cost saved successfully")


# ----------------- Global Bar Dispense Settings & Rules -----------------
@router.get("/bar-rules", response_model=APIResponse[list[BarDispenseRuleResponse]])
def get_bar_dispense_rules(
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    verify_branch_access(db, current_user, branchId)
    rules = inventory_service.list_bar_dispense_rules(db, branchId)
    return APIResponse(data=rules, message="Bar dispense rules retrieved")


@router.post("/bar-rules", response_model=APIResponse[BarDispenseRuleResponse], status_code=status.HTTP_201_CREATED)
def create_bar_dispense_rule(
    payload: BarDispenseRuleCreate,
    branchId: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    branch = verify_branch_access(db, current_user, branchId)
    rule = inventory_service.create_bar_dispense_rule(db, branch.restaurant_id, branchId, payload)
    return APIResponse(data=rule, message="Global bar dispense rule created successfully")


@router.put("/bar-rules/{rule_id}", response_model=APIResponse[BarDispenseRuleResponse])
def update_bar_dispense_rule(
    rule_id: int,
    payload: BarDispenseRuleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    rule = inventory_service.update_bar_dispense_rule(db, rule_id, payload)
    return APIResponse(data=rule, message="Global bar dispense rule updated successfully")


@router.delete("/bar-rules/{rule_id}", response_model=APIResponse[None])
def delete_bar_dispense_rule(
    rule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    inventory_service.delete_bar_dispense_rule(db, rule_id)
    return APIResponse(data=None, message="Global bar dispense rule deleted successfully")


@router.post("/bar-rules/{rule_id}/generate-pos-items", response_model=APIResponse[dict])
def generate_pos_shot_items_from_rule(
    rule_id: int,
    payload: BarDispenseRuleGenerateItemsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_inventory_manage),
):
    result = inventory_service.generate_pos_shot_items_from_rule(db, rule_id, payload)
    return APIResponse(
        data=result,
        message=f"Synced {result['created_count'] + result['updated_count']} POS shot item(s)",
    )

