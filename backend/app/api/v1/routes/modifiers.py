from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_db
from app.api.route_guards import require_product_manage
from app.models.user import User
from app.schemas.common import APIResponse
from app.schemas.modifier import (
    ModifierGroupCreate,
    ModifierGroupResponse,
    ModifierGroupUpdate,
    ModifierOptionCreate,
    ModifierOptionResponse,
    ModifierOptionUpdate,
    ProductModifierAssignRequest,
)
from app.services.modifier_service import modifier_service

router = APIRouter()


@router.get("/groups", response_model=APIResponse[list[ModifierGroupResponse]])
def list_modifier_groups(
    branch_id: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    data = modifier_service.list_groups(db, current_user, branch_id)
    return APIResponse(success=True, data=data)


@router.post("/groups", response_model=APIResponse[ModifierGroupResponse])
def create_modifier_group(
    payload: ModifierGroupCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    data = modifier_service.create_group(db, current_user, payload)
    return APIResponse(success=True, message="Modifier group created", data=data)


@router.put("/groups/{group_id}", response_model=APIResponse[ModifierGroupResponse])
def update_modifier_group(
    group_id: int,
    payload: ModifierGroupUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    data = modifier_service.update_group(db, current_user, group_id, payload)
    return APIResponse(success=True, message="Modifier group updated", data=data)


@router.delete("/groups/{group_id}", response_model=APIResponse[dict])
def delete_modifier_group(
    group_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    modifier_service.delete_group(db, current_user, group_id)
    return APIResponse(success=True, message="Modifier group deleted", data={})


@router.post("/groups/{group_id}/options", response_model=APIResponse[ModifierOptionResponse])
def add_modifier_option(
    group_id: int,
    payload: ModifierOptionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    data = modifier_service.add_option(db, current_user, group_id, payload)
    return APIResponse(success=True, message="Modifier option added", data=data)


@router.put("/options/{option_id}", response_model=APIResponse[ModifierOptionResponse])
def update_modifier_option(
    option_id: int,
    payload: ModifierOptionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    data = modifier_service.update_option(db, current_user, option_id, payload)
    return APIResponse(success=True, message="Modifier option updated", data=data)


@router.delete("/options/{option_id}", response_model=APIResponse[dict])
def delete_modifier_option(
    option_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    modifier_service.delete_option(db, current_user, option_id)
    return APIResponse(success=True, message="Modifier option deleted", data={})


@router.get("/products/{product_id}", response_model=APIResponse[list[ModifierGroupResponse]])
def get_product_modifier_groups(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    data = modifier_service.get_product_modifier_groups(db, current_user, product_id)
    return APIResponse(success=True, data=data)


@router.put("/products/{product_id}", response_model=APIResponse[list[ModifierGroupResponse]])
def assign_product_modifier_groups(
    product_id: int,
    payload: ProductModifierAssignRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_product_manage),
):
    data = modifier_service.assign_product_modifier_groups(
        db, current_user, product_id, payload.modifier_group_ids
    )
    return APIResponse(success=True, message="Product add-ons updated", data=data)
