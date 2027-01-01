import logging
from sqlalchemy.orm import Session
from app.core.exceptions import BadRequestException
from app.models.category import Category
from app.models.enums import CategoryType, GeneralStatus, ProductType, UserRole
from app.models.product import Product
from app.models.user import User
from app.repositories.product_repo import ProductRepository
from app.schemas.product import ProductCreate
from app.services.base import BaseCRUDService
from app.services.tenant_resolver import resolve_tenant_restaurant_id

logger = logging.getLogger(__name__)

class ProductService(BaseCRUDService[Product]):
    def __init__(self) -> None:
        super().__init__(ProductRepository(), entity_name="Product", resource_name="product")

    def list_products_for_user(
        self,
        db: Session,
        user: User,
        branch_id: int | None = None,
        category_id: int | None = None,
        product_type: str | None = None,
        search: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[int, list[Product]]:
        query = db.query(Product).filter(Product.is_deleted.is_(False))
        restaurant_id = resolve_tenant_restaurant_id(db, user, branch_id=branch_id)
        if user.role != UserRole.SUPER_ADMIN.value and not restaurant_id:
            return 0, []
        if restaurant_id:
            query = query.filter(Product.restaurant_id == restaurant_id)
        if branch_id:
            query = query.filter(Product.branch_id == branch_id)

        if category_id:
            query = query.filter(Product.category_id == category_id)

        if product_type:
            query = query.filter(Product.product_type == product_type.upper())

        if search:
            query = query.filter(Product.name.ilike(f"%{search.strip()}%"))

        query = query.order_by(Product.created_at.desc())
        total = query.count()
        items = query.offset(skip).limit(limit).all()
        return total, items

    @staticmethod
    def resolve_or_create_beverage_category(
        db: Session, restaurant_id: int, branch_id: int
    ) -> int:
        existing = (
            db.query(Category)
            .filter(
                Category.branch_id == branch_id,
                Category.is_deleted.is_(False),
                Category.category_type == CategoryType.BEVERAGE.value,
            )
            .order_by(Category.sort_order.asc(), Category.id.asc())
            .first()
        )
        if existing:
            return existing.id

        by_name = (
            db.query(Category)
            .filter(
                Category.branch_id == branch_id,
                Category.is_deleted.is_(False),
                Category.name.ilike("%beverage%"),
            )
            .first()
        )
        if by_name:
            return by_name.id

        cat = Category(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            name="Beverages",
            category_type=CategoryType.BEVERAGE.value,
            description="Soft drinks, mocktails, cocktails, and bar beverages",
            sort_order=99,
            status=GeneralStatus.ACTIVE.value,
        )
        db.add(cat)
        db.commit()
        db.refresh(cat)
        return cat.id

    def create_product(self, db: Session, data: ProductCreate, user: User) -> Product:
        restaurant_id = resolve_tenant_restaurant_id(
            db,
            user,
            explicit_restaurant_id=data.restaurant_id,
            branch_id=data.branch_id,
        )
        if not restaurant_id:
            raise BadRequestException("Could not resolve restaurant_id for this product")
        if data.category_id:
            cat = (
                db.query(Category)
                .filter(
                    Category.id == data.category_id,
                    Category.restaurant_id == restaurant_id,
                    Category.is_deleted.is_(False),
                )
                .first()
            )
            if not cat:
                raise BadRequestException("Invalid category_id for this restaurant")
        else:
            if data.product_type == ProductType.BEVERAGE:
                data.category_id = self.resolve_or_create_beverage_category(
                    db, restaurant_id=restaurant_id, branch_id=data.branch_id
                )
            else:
                raise BadRequestException("Category is required for food products")
        data.print_stations = [
            str(s).strip().upper()
            for s in (data.print_stations or [])
            if str(s).strip()
        ]
        data.print_station = data.print_stations[0] if data.print_stations else None
        return self.create(db, data, restaurant_id=restaurant_id)
