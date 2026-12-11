from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class PermissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    area: str
    name: str
    description: Optional[str] = None


class RoleCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=2, max_length=100)
    description: Optional[str] = Field(default="", max_length=255)
    permission_areas: list[str] = Field(default_factory=list)


class RoleUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    description: Optional[str] = Field(default=None, max_length=255)
    permission_areas: Optional[list[str]] = None


class RoleResponse(BaseModel):
    id: int
    restaurant_id: Optional[int] = None
    name: str
    description: Optional[str] = None
    is_system: bool
    permission_areas: list[str]
    user_count: int = 0
