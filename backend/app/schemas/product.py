import json
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def _parse_print_stations(raw) -> list[str]:
    if raw is None:
        return []
    if isinstance(raw, list):
        return [str(s).strip().upper() for s in raw if str(s).strip()]
    if isinstance(raw, str):
        txt = raw.strip()
        if not txt:
            return []
        try:
            parsed = json.loads(txt)
            if isinstance(parsed, list):
                return [str(s).strip().upper() for s in parsed if str(s).strip()]
        except Exception:
            pass
        return [p.strip().upper() for p in txt.split(",") if p.strip()]
    return []
from app.models.enums import ProductType
from app.schemas.category import CategoryResponse
from app.utils.validators import validate_safe_url

class ProductBase(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=1, max_length=200)
    product_type: ProductType = ProductType.FOOD
    description: str | None = Field(default="", max_length=2000)
    image: str | None = Field(default="", max_length=500)
    prep_time: str | None = Field(default="15-20 mins", max_length=50)
    available: bool = True
    requires_recipe: bool = True
    print_stations: list[str] = Field(default_factory=list)
    print_station: str | None = Field(default=None, max_length=40)
    featured_image: str | None = Field(default="", max_length=500)

    @field_validator("image", "featured_image")
    @classmethod
    def check_safe_urls(cls, v: str | None) -> str | None:
        return validate_safe_url(v)

    @model_validator(mode="before")
    @classmethod
    def map_incoming_fields(cls, data: any) -> any:
        if isinstance(data, dict):
            if "prepTime" in data and "prep_time" not in data:
                data["prep_time"] = data["prepTime"]
            if "featuredImage" in data and "featured_image" not in data:
                data["featured_image"] = data["featuredImage"]
            if "categoryId" in data and "category_id" not in data:
                data["category_id"] = data["categoryId"]
            if "branchId" in data and "branch_id" not in data:
                data["branch_id"] = data["branchId"]
            if "restaurantId" in data and "restaurant_id" not in data:
                data["restaurant_id"] = data["restaurantId"]
            if "productType" in data and "product_type" not in data:
                data["product_type"] = data["productType"]
            if isinstance(data.get("available"), str):
                data["available"] = data["available"].lower() in ("true", "1", "yes")
            if "requiresRecipe" in data and "requires_recipe" not in data:
                data["requires_recipe"] = data["requiresRecipe"]
            if isinstance(data.get("requires_recipe"), str):
                data["requires_recipe"] = data["requires_recipe"].lower() in ("true", "1", "yes")
            if "printStations" in data and "print_stations" not in data:
                data["print_stations"] = data["printStations"]
            if "print_stations" in data:
                data["print_stations"] = _parse_print_stations(data["print_stations"])
            if "printStation" in data and "print_station" not in data:
                data["print_station"] = data["printStation"]
        return data

class ProductCreate(ProductBase):
    restaurant_id: int | None = Field(default=None, gt=0)
    branch_id: int = Field(..., gt=0)
    category_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="before")
    @classmethod
    def map_create_fields(cls, data: any) -> any:
        if isinstance(data, dict):
            if "categoryId" in data and "category_id" not in data:
                data["category_id"] = data["categoryId"] or None
            if "branchId" in data and "branch_id" not in data:
                data["branch_id"] = data["branchId"]
            if "restaurantId" in data and "restaurant_id" not in data:
                data["restaurant_id"] = data["restaurantId"]
            if "productType" in data and "product_type" not in data:
                data["product_type"] = data["productType"]
            if "prepTime" in data and "prep_time" not in data:
                data["prep_time"] = data["prepTime"]
            if "featuredImage" in data and "featured_image" not in data:
                data["featured_image"] = data["featuredImage"]
            if "productType" in data and "product_type" not in data:
                data["product_type"] = data["productType"]
            if isinstance(data.get("available"), str):
                data["available"] = data["available"].lower() in ("true", "1", "yes")
            if "requiresRecipe" in data and "requires_recipe" not in data:
                data["requires_recipe"] = data["requiresRecipe"]
            if isinstance(data.get("requires_recipe"), str):
                data["requires_recipe"] = data["requires_recipe"].lower() in ("true", "1", "yes")
            if "printStations" in data and "print_stations" not in data:
                data["print_stations"] = data["printStations"]
            if "print_stations" in data:
                data["print_stations"] = _parse_print_stations(data["print_stations"])
            if "printStation" in data and "print_station" not in data:
                data["print_station"] = data["printStation"]
        return data

class ProductUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=1, max_length=200)
    product_type: ProductType | None = None
    description: str | None = Field(default=None, max_length=2000)
    image: str | None = Field(default=None, max_length=500)
    prep_time: str | None = Field(default=None, max_length=50)
    available: bool | None = None
    requires_recipe: bool | None = None
    print_stations: list[str] | None = None
    print_station: str | None = Field(default=None, max_length=40)
    featured_image: str | None = Field(default=None, max_length=500)
    category_id: int | None = Field(default=None, gt=0)

    @field_validator("image", "featured_image")
    @classmethod
    def check_safe_urls(cls, v: str | None) -> str | None:
        return validate_safe_url(v)

    @model_validator(mode="before")
    @classmethod
    def map_update_fields(cls, data: any) -> any:
        if isinstance(data, dict):
            if "categoryId" in data and "category_id" not in data:
                data["category_id"] = data["categoryId"]
            if "prepTime" in data and "prep_time" not in data:
                data["prep_time"] = data["prepTime"]
            if "featuredImage" in data and "featured_image" not in data:
                data["featured_image"] = data["featuredImage"]
            if "productType" in data and "product_type" not in data:
                data["product_type"] = data["productType"]
            if isinstance(data.get("available"), str):
                data["available"] = data["available"].lower() in ("true", "1", "yes")
            if "requiresRecipe" in data and "requires_recipe" not in data:
                data["requires_recipe"] = data["requiresRecipe"]
            if isinstance(data.get("requires_recipe"), str):
                data["requires_recipe"] = data["requires_recipe"].lower() in ("true", "1", "yes")
            if "printStations" in data and "print_stations" not in data:
                data["print_stations"] = data["printStations"]
            if "print_stations" in data:
                data["print_stations"] = _parse_print_stations(data["print_stations"])
            if "printStation" in data and "print_station" not in data:
                data["print_station"] = data["printStation"]
        return data

class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    _id: int | None = None
    restaurant_id: int
    restaurantId: int | None = None
    branch_id: int
    branchId: int | None = None
    category_id: int
    categoryId: int | None = None
    name: str
    product_type: str = "FOOD"
    productType: str | None = None
    description: str | None = ""
    image: str | None = ""
    prep_time: str | None = "15-20 mins"
    prepTime: str | None = None
    available: bool = True
    requires_recipe: bool = True
    requiresRecipe: bool | None = None
    print_stations: list[str] = Field(default_factory=list)
    printStations: list[str] | None = None
    print_station: str | None = None
    printStation: str | None = None
    featured_image: str | None = ""
    featuredImage: str | None = None
    category: CategoryResponse | None = None
    category_name: str | None = None
    categoryName: str | None = None

    @model_validator(mode="after")
    def sync_aliases(self) -> "ProductResponse":
        self._id = self.id
        self.restaurantId = self.restaurant_id
        self.branchId = self.branch_id
        self.categoryId = self.category_id
        self.prepTime = self.prep_time
        self.featuredImage = self.featured_image
        self.productType = self.product_type
        self.requiresRecipe = self.requires_recipe
        self.printStations = list(self.print_stations or [])
        self.printStation = self.print_station
        if self.category:
            self.category_name = self.category.name
            self.categoryName = self.category.name
        return self
