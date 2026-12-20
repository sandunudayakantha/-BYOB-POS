from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, require_any_permission
from app.api.permissions import USERS_MANAGE
from app.models.user import User
from app.schemas.common import APIResponse
from app.schemas.rbac import PermissionResponse, RoleCreate, RoleResponse, RoleUpdate
from app.services.rbac_service import RbacService

router = APIRouter()
service = RbacService()


@router.get("/permissions", response_model=APIResponse[list[PermissionResponse]])
def list_permissions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.list_permissions(db, current_user),
        message="Permissions retrieved",
    )


@router.get("/roles", response_model=APIResponse[list[RoleResponse]])
def list_roles(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.list_roles(db, current_user),
        message="Roles retrieved",
    )


@router.post("/roles", response_model=APIResponse[RoleResponse], status_code=status.HTTP_201_CREATED)
def create_role(
    payload: RoleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.create_role(db, current_user, payload),
        message="Role created successfully",
    )


@router.patch("/roles/{role_id}", response_model=APIResponse[RoleResponse])
def update_role(
    role_id: int,
    payload: RoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    return APIResponse(
        data=service.update_role(db, current_user, role_id, payload),
        message="Role updated successfully",
    )


@router.delete("/roles/{role_id}", response_model=APIResponse[None])
def delete_role(
    role_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(USERS_MANAGE)),
):
    service.delete_role(db, current_user, role_id)
    return APIResponse(data=None, message="Role deleted successfully")
