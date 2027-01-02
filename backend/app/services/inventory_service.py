from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.exceptions import AuthorizationException, BadRequestException, NotFoundException
from app.models.enums import BatchStatus, InventoryItemType, InventoryTransactionType, PrepBatchStatus
from app.models.inventory import (
    BarDispenseRule,
    InventoryItem,
    InventoryTransaction,
    KitchenPrepBatch,
    KitchenPrepDefinition,
    ProductRecipeItem,
    RawInventoryBatch,
    Supplier,
    UnitOfMeasure,
)
from app.models.product import Product
from app.schemas.inventory import (
    BarDispenseRuleCreate,
    BarDispenseRuleUpdate,
    InventoryItemCreate,
    InventoryItemUpdate,
    KitchenPrepBatchCreate,
    KitchenPrepDefinitionCreate,
    KitchenPrepDefinitionUpdate,
    ProductRecipeSaveRequest,
    RawInventoryBatchCreate,
    SupplierCreate,
    SupplierUpdate,
    UnitOfMeasureCreate,
)

import logging
from app.repositories.uom_repo import UnitOfMeasureRepository
from app.repositories.supplier_repo import SupplierRepository
from app.repositories.inventory_item_repo import InventoryItemRepository

logger = logging.getLogger(__name__)

class InventoryService:
    def __init__(self) -> None:
        self.uom_repo = UnitOfMeasureRepository()
        self.supplier_repo = SupplierRepository()
        self.item_repo = InventoryItemRepository()

    # ----------------- UOM Operations -----------------
    def list_uoms(self, db: Session, restaurant_id: int) -> list[UnitOfMeasure]:
        return self.uom_repo._active_query(db).filter(
            UnitOfMeasure.restaurant_id == restaurant_id
        ).order_by(UnitOfMeasure.name.asc()).all()

    def create_uom(self, db: Session, restaurant_id: int, payload: UnitOfMeasureCreate) -> UnitOfMeasure:
        data = {
            "restaurant_id": restaurant_id,
            "name": payload.name,
            "symbol": payload.symbol,
            "uom_type": payload.uom_type,
            "base_unit_id": payload.base_unit_id,
            "conversion_factor": payload.conversion_factor,
        }
        return self.uom_repo.create(db, data)

    # ----------------- Supplier Operations -----------------
    def list_suppliers(self, db: Session, branch_id: int) -> list[Supplier]:
        return self.supplier_repo._active_query(db).filter(
            Supplier.branch_id == branch_id
        ).order_by(Supplier.name.asc()).all()


    def create_supplier(self, db: Session, restaurant_id: int, branch_id: int, payload: SupplierCreate) -> Supplier:
        supplier = Supplier(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            name=payload.name,
            contact_person=payload.contact_person,
            phone=payload.phone,
            email=payload.email,
            address=payload.address,
            is_active=payload.is_active,
        )
        db.add(supplier)
        db.commit()
        db.refresh(supplier)
        return supplier

    def update_supplier(
        self,
        db: Session,
        supplier_id: int,
        payload: SupplierUpdate,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> Supplier:
        supplier = db.query(Supplier).filter(Supplier.id == supplier_id, Supplier.is_deleted == False).first()
        if not supplier:
            raise NotFoundException("Supplier not found")
        if not is_super_admin and restaurant_id is not None and supplier.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to modify this supplier")
        for k, v in payload.model_dump(exclude_unset=True).items():
            setattr(supplier, k, v)
        db.commit()
        db.refresh(supplier)
        return supplier

    def delete_supplier(
        self,
        db: Session,
        supplier_id: int,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> None:
        supplier = db.query(Supplier).filter(Supplier.id == supplier_id, Supplier.is_deleted == False).first()
        if not supplier:
            raise NotFoundException("Supplier not found")
        if not is_super_admin and restaurant_id is not None and supplier.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to delete this supplier")
        supplier.is_deleted = True
        db.commit()

    # ----------------- Inventory Items Operations -----------------
    def _sync_prep_definitions_output_items(self, db: Session, branch_id: int) -> None:
        """
        Ensures all kitchen prep definitions have a corresponding output InventoryItem
        of type PREPARED_ITEM so they can be selected in recipes and tracked in stock.
        """
        preps = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.branch_id == branch_id,
            KitchenPrepDefinition.is_deleted == False
        ).all()
        updated = False
        for p in preps:
            if p.portion_size_value and p.portion_size_value > Decimal("0"):
                current_sym = (p.uom.symbol.lower() if p.uom and p.uom.symbol else "")
                if not p.uom_id or current_sym not in ("portion", "pc", "pcs"):
                    portion_uom = db.query(UnitOfMeasure).filter(
                        UnitOfMeasure.restaurant_id == p.restaurant_id,
                        UnitOfMeasure.is_deleted == False,
                        (func.lower(UnitOfMeasure.symbol) == "portion") | (func.lower(UnitOfMeasure.name) == "portion")
                    ).first()
                    if not portion_uom:
                        portion_uom = UnitOfMeasure(
                            restaurant_id=p.restaurant_id,
                            name="Portion",
                            symbol="portion",
                            uom_type=UOMType.PIECE_COUNT.value,
                            conversion_factor=Decimal("1.0000"),
                        )
                        db.add(portion_uom)
                        db.flush()
                    p.uom_id = portion_uom.id
                    updated = True

            out_item = None
            if p.output_item_id:
                out_item = db.query(InventoryItem).filter(
                    InventoryItem.id == p.output_item_id,
                    InventoryItem.is_deleted == False
                ).first()

            if not out_item:
                base_raw = p.base_raw_item
                clean_name = p.name.strip()
                sku_base = "".join(c for c in clean_name.upper() if c.isalnum())[:8] or "PREP"
                out_item = InventoryItem(
                    restaurant_id=p.restaurant_id,
                    branch_id=p.branch_id,
                    supplier_id=base_raw.supplier_id if base_raw else None,
                    uom_id=p.uom_id or (base_raw.uom_id if base_raw else 1),
                    name=clean_name,
                    sku=f"PREP-{sku_base}-{p.id}",
                    item_type=InventoryItemType.PREPARED_ITEM.value,
                    current_stock=p.current_stock or Decimal("0.000"),
                    reorder_threshold=Decimal("0.000"),
                    unit_cost=p.unit_cost or Decimal("0.00"),
                    is_active=True,
                )
                db.add(out_item)
                db.flush()
                p.output_item_id = out_item.id
                updated = True
            else:
                changed = False
                if out_item.name != p.name:
                    out_item.name = p.name
                    changed = True
                if out_item.current_stock != p.current_stock:
                    out_item.current_stock = p.current_stock
                    changed = True
                if out_item.unit_cost != p.unit_cost:
                    out_item.unit_cost = p.unit_cost
                    changed = True
                if p.uom_id and out_item.uom_id != p.uom_id:
                    out_item.uom_id = p.uom_id
                    changed = True
                if changed:
                    updated = True
        if updated:
            db.commit()

    def list_inventory_items(
        self,
        db: Session,
        branch_id: int,
        item_type: Optional[str] = None,
        search: Optional[str] = None,
        exclude_prepared: bool = False,
        skip: int = 0,
        limit: Optional[int] = None,
    ) -> list[dict] | tuple[int, list[dict]]:
        self._sync_prep_definitions_output_items(db, branch_id)
        query = db.query(InventoryItem).filter(
            InventoryItem.branch_id == branch_id,
            InventoryItem.is_deleted == False
        )
        if exclude_prepared:
            query = query.filter(InventoryItem.item_type != InventoryItemType.PREPARED_ITEM.value)
        if item_type:
            query = query.filter(InventoryItem.item_type == item_type)
        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(
                (InventoryItem.name.ilike(term))
                | (InventoryItem.sku.ilike(term))
            )
        ordered = query.order_by(InventoryItem.name.asc(), InventoryItem.id.asc())
        if limit is not None:
            total = ordered.count()
            items = ordered.offset(skip).limit(limit).all()
            return total, [self._format_inventory_item_dict(it) for it in items]
        items = ordered.all()
        return [self._format_inventory_item_dict(it) for it in items]

    def _format_inventory_item_dict(self, it: InventoryItem) -> dict:
        return {
            "id": it.id,
            "restaurant_id": it.restaurant_id,
            "branch_id": it.branch_id,
            "supplier_id": it.supplier_id,
            "supplier_name": it.supplier.name if it.supplier else None,
            "uom_id": it.uom_id,
            "uom_symbol": it.uom.symbol if it.uom else None,
            "uom_name": it.uom.name if it.uom else None,
            "name": it.name,
            "sku": it.sku or "",
            "item_type": it.item_type,
            "current_stock": it.current_stock,
            "reorder_threshold": it.reorder_threshold,
            "unit_cost": it.unit_cost,
            "is_active": it.is_active,
            "pack_size": it.pack_size,
            "dispense_uom_id": it.dispense_uom_id,
            "dispense_uom_symbol": it.dispense_uom_symbol,
            "linked_product_id": it.linked_product_id,
            "linked_product_name": it.linked_product.name if it.linked_product else None,
            "bottle_breakdown": it.bottle_breakdown,
            "can_make_preps": bool(getattr(it, "can_make_preps", True)),
        }

    def create_inventory_item(self, db: Session, restaurant_id: int, branch_id: int, payload: InventoryItemCreate) -> InventoryItem:
        item = InventoryItem(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            supplier_id=payload.supplier_id,
            uom_id=payload.uom_id,
            name=payload.name,
            sku=payload.sku,
            item_type=payload.item_type,
            current_stock=payload.current_stock,
            reorder_threshold=payload.reorder_threshold,
            unit_cost=payload.unit_cost,
            is_active=payload.is_active,
            can_make_preps=payload.can_make_preps,
            pack_size=payload.pack_size,
            dispense_uom_id=payload.dispense_uom_id,
            linked_product_id=payload.linked_product_id,
        )
        db.add(item)
        db.commit()
        db.refresh(item)

        # Auto-create menu product if requested (e.g. for DIRECT_RESALE cans/bottles)
        if payload.auto_create_menu_product:
            from app.models.product import Product
            from app.models.inventory import ProductRecipeItem
            from app.services.product_service import ProductService

            target_cat_id = payload.category_id
            if not target_cat_id:
                target_cat_id = ProductService.resolve_or_create_beverage_category(
                    db, restaurant_id=restaurant_id, branch_id=branch_id
                )

            prod_type = (
                "BEVERAGE"
                if payload.item_type in ("DIRECT_RESALE", "BAR_BEVERAGE")
                else "FOOD"
            )
            cleaned_stations = [
                str(s).strip().upper()
                for s in (payload.print_stations or [])
                if str(s).strip()
            ]
            # Default: direct-sale beverages do NOT require a mixology recipe
            req_recipe = (
                bool(payload.requires_recipe)
                if payload.requires_recipe is not None
                else (prod_type != "BEVERAGE")
            )
            prod = Product(
                restaurant_id=restaurant_id,
                branch_id=branch_id,
                category_id=target_cat_id,
                name=payload.name,
                product_type=prod_type,
                requires_recipe=req_recipe,
                print_stations=cleaned_stations,
                print_station=cleaned_stations[0] if cleaned_stations else None,
                description=f"Direct consumption item: {payload.name}",
                available=True,
            )
            db.add(prod)
            db.flush()

            item.linked_product_id = prod.id

            # Create 1:1 recipe
            recipe_item = ProductRecipeItem(
                product_id=prod.id,
                inventory_item_id=item.id,
                uom_id=payload.uom_id,
                quantity=Decimal("1.000"),
                wastage_factor_percent=Decimal("0.00"),
            )
            db.add(recipe_item)
            db.commit()
            db.refresh(item)

        # Log initial stock transaction and batch if current_stock > 0
        if payload.current_stock > 0:
            batch = RawInventoryBatch(
                inventory_item_id=item.id,
                branch_id=branch_id,
                supplier_id=payload.supplier_id,
                batch_number="BATCH-INIT",
                quantity_received=payload.current_stock,
                quantity_remaining=payload.current_stock,
                unit_cost=payload.unit_cost,
                received_date=date.today(),
                expiry_date=None,
                status=BatchStatus.ACTIVE.value,
                notes="Initial stock inward",
            )
            db.add(batch)

            tx = InventoryTransaction(
                inventory_item_id=item.id,
                branch_id=branch_id,
                transaction_type=InventoryTransactionType.PURCHASE_IN.value,
                quantity_delta=payload.current_stock,
                unit_cost_at_time=payload.unit_cost,
                notes="Initial stock inward",
            )
            db.add(tx)
            db.flush()

            total_init_cost = payload.current_stock * payload.unit_cost
            if payload.record_as_expense and total_init_cost > Decimal("0"):
                from app.services.finance_service import FinanceService

                parsed_due_date = None
                if payload.due_date:
                    try:
                        parsed_due_date = datetime.strptime(payload.due_date, "%Y-%m-%d").date()
                    except ValueError:
                        parsed_due_date = None

                FinanceService().record_inventory_purchase_expense(
                    db=db,
                    restaurant_id=item.restaurant_id,
                    branch_id=branch_id,
                    batch_id=batch.id,
                    item_name=item.name,
                    batch_number="BATCH-INIT",
                    total_cost=total_init_cost,
                    entry_date=date.today(),
                    payment_method=payload.payment_method or "CASH",
                    cheque_no=payload.cheque_no or "",
                    due_date=parsed_due_date,
                    notes="Initial stock purchase",
                )

            db.commit()

        return item

    def update_inventory_item(
        self,
        db: Session,
        item_id: int,
        payload: InventoryItemUpdate,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> InventoryItem:
        item = db.query(InventoryItem).filter(InventoryItem.id == item_id, InventoryItem.is_deleted == False).first()
        if not item:
            raise NotFoundException("Inventory item not found")
        if not is_super_admin and restaurant_id is not None and item.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to modify this inventory item")

        old_stock = item.current_stock
        for k, v in payload.model_dump(exclude_unset=True).items():
            setattr(item, k, v)
        db.commit()

        # If stock adjusted manually
        if payload.current_stock is not None and payload.current_stock != old_stock:
            diff = payload.current_stock - old_stock
            tx = InventoryTransaction(
                inventory_item_id=item.id,
                branch_id=item.branch_id,
                transaction_type=InventoryTransactionType.MANUAL_ADJUSTMENT.value,
                quantity_delta=diff,
                unit_cost_at_time=item.unit_cost,
                notes="Manual stock count adjustment",
            )
            db.add(tx)
            db.commit()

        db.refresh(item)
        return item

    def delete_inventory_item(
        self,
        db: Session,
        item_id: int,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> None:
        item = db.query(InventoryItem).filter(InventoryItem.id == item_id, InventoryItem.is_deleted == False).first()
        if not item:
            raise NotFoundException("Inventory item not found")
        if not is_super_admin and restaurant_id is not None and item.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to delete this inventory item")
        item.is_deleted = True
        preps = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.base_raw_item_id == item.id,
            KitchenPrepDefinition.is_deleted == False,
        ).all()
        for prep in preps:
            prep.is_deleted = True
            if prep.output_item and not prep.output_item.is_deleted:
                prep.output_item.is_deleted = True
        db.commit()

    # ----------------- Raw Inventory Batches Operations -----------------
    def add_stock_batch(
        self, db: Session, branch_id: int, item_id: int, payload: RawInventoryBatchCreate
    ) -> RawInventoryBatch:
        item = db.query(InventoryItem).filter(
            InventoryItem.id == item_id,
            InventoryItem.branch_id == branch_id,
            InventoryItem.is_deleted == False
        ).first()
        if not item:
            raise NotFoundException("Inventory item not found")

        # Parse received_date and expiry_date
        rec_date = date.today()
        if payload.received_date:
            try:
                rec_date = datetime.strptime(payload.received_date, "%Y-%m-%d").date()
            except ValueError:
                rec_date = date.today()

        exp_date = None
        if payload.expiry_date:
            try:
                exp_date = datetime.strptime(payload.expiry_date, "%Y-%m-%d").date()
            except ValueError:
                exp_date = None

        batch_no = payload.batch_number.strip() if payload.batch_number else ""
        if not batch_no:
            batch_no = f"BAT-{datetime.now().strftime('%y%m%d%H%M%S')}"

        batch = RawInventoryBatch(
            inventory_item_id=item.id,
            branch_id=branch_id,
            supplier_id=payload.supplier_id or item.supplier_id,
            batch_number=batch_no,
            quantity_received=payload.quantity,
            quantity_remaining=payload.quantity,
            unit_cost=payload.unit_cost,
            received_date=rec_date,
            expiry_date=exp_date,
            status=BatchStatus.ACTIVE.value,
            notes=payload.notes or "",
        )
        db.add(batch)

        # Update InventoryItem current stock & weighted average unit cost
        total_old_cost = item.current_stock * item.unit_cost
        new_batch_cost = payload.quantity * payload.unit_cost
        new_total_stock = item.current_stock + payload.quantity

        if new_total_stock > 0:
            weighted_cost = (total_old_cost + new_batch_cost) / new_total_stock
            item.unit_cost = round(weighted_cost, 2)

        item.current_stock = new_total_stock
        if payload.supplier_id:
            item.supplier_id = payload.supplier_id

        # Record InventoryTransaction
        tx = InventoryTransaction(
            inventory_item_id=item.id,
            branch_id=branch_id,
            transaction_type=InventoryTransactionType.PURCHASE_IN.value,
            quantity_delta=payload.quantity,
            unit_cost_at_time=payload.unit_cost,
            reference_id=batch_no,
            notes=f"Inward Batch {batch_no}" + (f" | Exp: {exp_date}" if exp_date else ""),
        )
        db.add(tx)
        db.flush()

        # Auto-record inventory purchase as a Finance Expense
        total_purchase_cost = payload.quantity * payload.unit_cost
        if total_purchase_cost > Decimal("0"):
            from app.services.finance_service import FinanceService

            parsed_due_date = None
            if payload.due_date:
                try:
                    parsed_due_date = datetime.strptime(payload.due_date, "%Y-%m-%d").date()
                except ValueError:
                    parsed_due_date = None

            FinanceService().record_inventory_purchase_expense(
                db=db,
                restaurant_id=item.restaurant_id,
                branch_id=branch_id,
                batch_id=batch.id,
                item_name=item.name,
                batch_number=batch_no,
                total_cost=total_purchase_cost,
                entry_date=rec_date,
                payment_method=payload.payment_method or "CASH",
                cheque_no=payload.cheque_no or "",
                due_date=parsed_due_date,
                notes=payload.notes or "",
            )

        db.commit()
        db.refresh(batch)
        return batch

    def list_item_batches(
        self,
        db: Session,
        item_id: int,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
        skip: int = 0,
        limit: int | None = None,
    ) -> list[dict] | tuple[int, list[dict]]:
        item = db.query(InventoryItem).filter(InventoryItem.id == item_id, InventoryItem.is_deleted == False).first()
        if not item:
            raise NotFoundException("Inventory item not found")
        if not is_super_admin and restaurant_id is not None and item.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to view batches for this inventory item")

        ordered = db.query(RawInventoryBatch).filter(
            RawInventoryBatch.inventory_item_id == item_id,
            RawInventoryBatch.is_deleted == False
        ).order_by(
            RawInventoryBatch.status.asc(),
            RawInventoryBatch.expiry_date.asc().nullslast(),
            RawInventoryBatch.received_date.asc(),
            RawInventoryBatch.id.desc(),
        )

        total: int | None = None
        if limit is not None:
            total = ordered.count()
            batches = ordered.offset(skip).limit(limit).all()
        else:
            batches = ordered.all()

        results = []
        for b in batches:
            results.append({
                "id": b.id,
                "inventory_item_id": b.inventory_item_id,
                "branch_id": b.branch_id,
                "supplier_id": b.supplier_id,
                "supplier_name": b.supplier.name if b.supplier else None,
                "batch_number": b.batch_number,
                "quantity_received": b.quantity_received,
                "quantity_remaining": b.quantity_remaining,
                "unit_cost": b.unit_cost,
                "received_date": b.received_date.isoformat() if b.received_date else "",
                "expiry_date": b.expiry_date.isoformat() if b.expiry_date else None,
                "status": b.status,
                "notes": b.notes or "",
                "created_at": b.created_at.isoformat() if b.created_at else "",
            })
        if total is not None:
            return total, results
        return results

    # ----------------- Kitchen Prep Definitions Operations -----------------
    def list_prep_definitions(
        self,
        db: Session,
        branch_id: int,
        raw_item_id: Optional[int] = None,
        search: Optional[str] = None,
        skip: int = 0,
        limit: Optional[int] = None,
    ) -> list[dict] | tuple[int, list[dict]]:
        query = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.branch_id == branch_id,
            KitchenPrepDefinition.is_deleted == False
        )
        if raw_item_id:
            query = query.filter(KitchenPrepDefinition.base_raw_item_id == raw_item_id)
        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(KitchenPrepDefinition.name.ilike(term))
        ordered = query.order_by(KitchenPrepDefinition.name.asc(), KitchenPrepDefinition.id.asc())

        total: int | None = None
        if limit is not None:
            total = ordered.count()
            preps = ordered.offset(skip).limit(limit).all()
        else:
            preps = ordered.all()

        results = []
        for p in preps:
            uom_sym = p.uom.symbol if p.uom else (p.base_raw_item.uom.symbol if p.base_raw_item and p.base_raw_item.uom else "")
            results.append({
                "id": p.id,
                "restaurant_id": p.restaurant_id,
                "branch_id": p.branch_id,
                "name": p.name,
                "description": p.description or "",
                "base_raw_item_id": p.base_raw_item_id,
                "base_raw_item_name": p.base_raw_item.name if p.base_raw_item else None,
                "base_raw_item_uom_symbol": p.base_raw_item.uom.symbol if p.base_raw_item and p.base_raw_item.uom else "",
                "output_item_id": p.output_item_id,
                "output_item_name": p.output_item.name if p.output_item else p.name,
                "uom_id": p.uom_id or (p.base_raw_item.uom_id if p.base_raw_item else None),
                "uom_symbol": uom_sym,
                "portion_size_value": p.portion_size_value,
                "portion_size_uom_id": p.portion_size_uom_id,
                "portion_size_uom_symbol": p.portion_size_uom.symbol if p.portion_size_uom else None,
                "current_stock": p.current_stock,
                "unit_cost": p.unit_cost,
                "expected_yield_percent": p.expected_yield_percent,
                "requires_image_evidence": p.requires_image_evidence,
                "track_wastage": p.track_wastage,
                "requires_wastage_image": p.requires_wastage_image,
            })
        if total is not None:
            return total, results
        return results

    def create_prep_definition(
        self, db: Session, restaurant_id: int, branch_id: int, payload: KitchenPrepDefinitionCreate
    ) -> KitchenPrepDefinition:
        base_raw = db.query(InventoryItem).filter(
            InventoryItem.id == payload.base_raw_item_id,
            InventoryItem.is_deleted == False
        ).first()
        if not base_raw:
            raise NotFoundException("Source raw material not found")
        if not getattr(base_raw, "can_make_preps", True):
            raise BadRequestException(f"Item '{base_raw.name}' is marked as not eligible for kitchen preps.")

        uom_id = payload.uom_id or base_raw.uom_id
        if payload.portion_size_value and payload.portion_size_value > Decimal("0"):
            portion_uom = db.query(UnitOfMeasure).filter(
                UnitOfMeasure.restaurant_id == restaurant_id,
                UnitOfMeasure.is_deleted == False,
                (func.lower(UnitOfMeasure.symbol) == "portion") | (func.lower(UnitOfMeasure.name) == "portion")
            ).first()
            if not portion_uom:
                portion_uom = UnitOfMeasure(
                    restaurant_id=restaurant_id,
                    name="Portion",
                    symbol="portion",
                    uom_type=UOMType.PIECE_COUNT.value,
                    conversion_factor=Decimal("1.0000"),
                )
                db.add(portion_uom)
                db.flush()
            uom_id = portion_uom.id

        output_item_id = payload.output_item_id
        if not output_item_id:
            clean_name = payload.name.strip()
            sku_base = "".join(c for c in clean_name.upper() if c.isalnum())[:8] or "PREP"
            out_item = InventoryItem(
                restaurant_id=restaurant_id,
                branch_id=branch_id,
                supplier_id=base_raw.supplier_id,
                uom_id=uom_id,
                name=clean_name,
                sku=f"PREP-{sku_base}-{branch_id}",
                item_type=InventoryItemType.PREPARED_ITEM.value,
                current_stock=Decimal("0.000"),
                reorder_threshold=Decimal("0.000"),
                unit_cost=base_raw.unit_cost,
                is_active=True,
            )
            db.add(out_item)
            db.flush()
            output_item_id = out_item.id

        prep = KitchenPrepDefinition(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            name=payload.name,
            description=payload.description,
            base_raw_item_id=payload.base_raw_item_id,
            output_item_id=output_item_id,
            uom_id=uom_id,
            current_stock=Decimal("0.000"),
            unit_cost=base_raw.unit_cost,
            expected_yield_percent=payload.expected_yield_percent,
            portion_size_value=payload.portion_size_value,
            portion_size_uom_id=payload.portion_size_uom_id,
            requires_image_evidence=payload.requires_image_evidence,
            track_wastage=payload.track_wastage,
            requires_wastage_image=payload.requires_wastage_image,
        )
        db.add(prep)
        db.commit()
        db.refresh(prep)
        return prep

    def update_prep_definition(
        self,
        db: Session,
        prep_id: int,
        payload: KitchenPrepDefinitionUpdate,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> KitchenPrepDefinition:
        prep = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.id == prep_id, KitchenPrepDefinition.is_deleted == False
        ).first()
        if not prep:
            raise NotFoundException("Kitchen prep definition not found")
        if not is_super_admin and restaurant_id is not None and prep.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to modify this prep definition")
        for k, v in payload.model_dump(exclude_unset=True).items():
            setattr(prep, k, v)
        if payload.portion_size_value is not None:
            if payload.portion_size_value > Decimal("0"):
                portion_uom = db.query(UnitOfMeasure).filter(
                    UnitOfMeasure.restaurant_id == prep.restaurant_id,
                    UnitOfMeasure.is_deleted == False,
                    (func.lower(UnitOfMeasure.symbol) == "portion") | (func.lower(UnitOfMeasure.name) == "portion")
                ).first()
                if not portion_uom:
                    portion_uom = UnitOfMeasure(
                        restaurant_id=prep.restaurant_id,
                        name="Portion",
                        symbol="portion",
                        uom_type=UOMType.PIECE_COUNT.value,
                        conversion_factor=Decimal("1.0000"),
                    )
                    db.add(portion_uom)
                    db.flush()
                prep.uom_id = portion_uom.id
            else:
                prep.portion_size_value = None
                prep.portion_size_uom_id = None
        if prep.output_item:
            if payload.name is not None:
                prep.output_item.name = payload.name
            if prep.uom_id is not None:
                prep.output_item.uom_id = prep.uom_id
            prep.output_item.unit_cost = prep.unit_cost
        db.commit()
        db.refresh(prep)
        return prep

    def delete_prep_definition(
        self,
        db: Session,
        prep_id: int,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> None:
        prep = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.id == prep_id, KitchenPrepDefinition.is_deleted == False
        ).first()
        if not prep:
            raise NotFoundException("Kitchen prep definition not found")
        if not is_super_admin and restaurant_id is not None and prep.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to delete this prep definition")
        prep.is_deleted = True
        if prep.output_item:
            prep.output_item.is_deleted = True
        db.commit()

    # ----------------- Kitchen Prep Batch Execution -----------------
    def log_prep_batch(
        self, db: Session, branch_id: int, user_id: int, payload: KitchenPrepBatchCreate
    ) -> KitchenPrepBatch:
        prep_def = db.query(KitchenPrepDefinition).filter(
            KitchenPrepDefinition.id == payload.prep_definition_id,
            KitchenPrepDefinition.is_deleted == False
        ).first()
        if not prep_def:
            raise NotFoundException("Prep definition not found")

        # Validate mandatory image evidence if required by admin definition
        if prep_def.requires_image_evidence and not payload.prep_image_url:
            raise BadRequestException("A photo of the prepared batch is required as evidence.")

        # Validate wastage rules if required
        if prep_def.track_wastage:
            if payload.wastage_quantity is None or payload.wastage_quantity < 0:
                raise BadRequestException("Wastage quantity must be recorded for this prep.")
            if prep_def.requires_wastage_image and not payload.wastage_image_url:
                raise BadRequestException("A photo of the wastage/trimmings is required.")

        raw_item = prep_def.base_raw_item
        output_item = prep_def.output_item

        if raw_item.current_stock < payload.raw_input_quantity:
            raise BadRequestException(f"Insufficient stock for {raw_item.name}. Available: {raw_item.current_stock}")

        # Compute unit cost for prepped item: (raw_input_qty * raw_item.unit_cost) / actual_yield_quantity
        total_batch_cost = payload.raw_input_quantity * raw_item.unit_cost
        unit_cost = total_batch_cost / payload.actual_yield_quantity if payload.actual_yield_quantity > 0 else Decimal("0.00")

        # 1. Deduct raw item stock and deplete batches automatically via FEFO/FIFO
        raw_item.current_stock -= payload.raw_input_quantity
        tx_out = InventoryTransaction(
            inventory_item_id=raw_item.id,
            branch_id=branch_id,
            transaction_type=InventoryTransactionType.KITCHEN_PREP_CONSUMED.value,
            quantity_delta=-payload.raw_input_quantity,
            unit_cost_at_time=raw_item.unit_cost,
            notes=f"Used for prep batch: {prep_def.name}",
        )
        db.add(tx_out)

        # Deplete batches sequentially: earliest expiry date first, then earliest received date (FEFO / FIFO)
        needed_qty = payload.raw_input_quantity
        active_batches = db.query(RawInventoryBatch).filter(
            RawInventoryBatch.inventory_item_id == raw_item.id,
            RawInventoryBatch.status == BatchStatus.ACTIVE.value,
            RawInventoryBatch.quantity_remaining > 0,
            RawInventoryBatch.is_deleted == False
        ).order_by(
            RawInventoryBatch.expiry_date.asc().nullslast(),
            RawInventoryBatch.received_date.asc(),
            RawInventoryBatch.id.asc()
        ).all()

        for b in active_batches:
            if needed_qty <= 0:
                break
            if b.quantity_remaining <= needed_qty:
                needed_qty -= b.quantity_remaining
                b.quantity_remaining = Decimal("0.000")
                b.status = BatchStatus.DEPLETED.value
            else:
                b.quantity_remaining -= needed_qty
                needed_qty = Decimal("0.000")

        # 2. Add output prepared item stock and update its unit cost
        if not output_item:
            clean_name = prep_def.name.strip()
            sku_base = "".join(c for c in clean_name.upper() if c.isalnum())[:8] or "PREP"
            output_item = InventoryItem(
                restaurant_id=prep_def.restaurant_id,
                branch_id=branch_id,
                supplier_id=raw_item.supplier_id if raw_item else None,
                uom_id=prep_def.uom_id or (raw_item.uom_id if raw_item else 1),
                name=clean_name,
                sku=f"PREP-{sku_base}-{prep_def.id}",
                item_type=InventoryItemType.PREPARED_ITEM.value,
                current_stock=Decimal("0.000"),
                reorder_threshold=Decimal("0.000"),
                unit_cost=prep_def.unit_cost or Decimal("0.00"),
                is_active=True,
            )
            db.add(output_item)
            db.flush()
            prep_def.output_item_id = output_item.id

        if output_item:
            output_item.current_stock += payload.actual_yield_quantity
            output_item.unit_cost = round(unit_cost, 2)
            tx_in = InventoryTransaction(
                inventory_item_id=output_item.id,
                branch_id=branch_id,
                transaction_type=InventoryTransactionType.KITCHEN_PREP_PRODUCED.value,
                quantity_delta=payload.actual_yield_quantity,
                unit_cost_at_time=round(unit_cost, 2),
                notes=f"Batch produced from {raw_item.name}",
            )
            db.add(tx_in)

        # Update prep definition direct stock tracking
        prep_def.current_stock += payload.actual_yield_quantity
        prep_def.unit_cost = round(unit_cost, 2)

        # 3. If wastage recorded, log transaction
        if payload.wastage_quantity and payload.wastage_quantity > 0:
            tx_waste = InventoryTransaction(
                inventory_item_id=raw_item.id,
                branch_id=branch_id,
                transaction_type=InventoryTransactionType.WASTAGE_LOGGED.value,
                quantity_delta=payload.wastage_quantity,
                unit_cost_at_time=raw_item.unit_cost,
                notes=f"Wastage on prep {prep_def.name}: {payload.wastage_reason or ''}",
            )
            db.add(tx_waste)

        # 4. Save batch record
        batch = KitchenPrepBatch(
            prep_definition_id=prep_def.id,
            branch_id=branch_id,
            prepared_by_user_id=user_id,
            raw_input_quantity=payload.raw_input_quantity,
            actual_yield_quantity=payload.actual_yield_quantity,
            wastage_quantity=payload.wastage_quantity or Decimal("0.000"),
            wastage_reason=payload.wastage_reason or "",
            prep_image_url=payload.prep_image_url or "",
            wastage_image_url=payload.wastage_image_url or "",
            calculated_unit_cost=round(unit_cost, 2),
            status=PrepBatchStatus.COMPLETED.value,
        )
        db.add(batch)
        db.commit()
        db.refresh(batch)
        return batch

    def _format_prep_batch_dict(self, b: KitchenPrepBatch) -> dict:
        prep = b.prep_definition
        raw = prep.base_raw_item if prep else None
        return {
            "id": b.id,
            "prep_definition_id": b.prep_definition_id,
            "prep_definition_name": prep.name if prep else None,
            "base_raw_item_id": prep.base_raw_item_id if prep else None,
            "base_raw_item_name": raw.name if raw else None,
            "base_raw_item_uom_symbol": raw.uom.symbol if (raw and raw.uom) else "",
            "output_uom_symbol": prep.uom.symbol if (prep and prep.uom) else (raw.uom.symbol if (raw and raw.uom) else ""),
            "branch_id": b.branch_id,
            "prepared_by_user_id": b.prepared_by_user_id,
            "prepared_by_name": b.prepared_by.name if b.prepared_by else "Staff",
            "raw_input_quantity": b.raw_input_quantity,
            "actual_yield_quantity": b.actual_yield_quantity,
            "wastage_quantity": b.wastage_quantity,
            "wastage_reason": b.wastage_reason or "",
            "prep_image_url": b.prep_image_url or "",
            "wastage_image_url": b.wastage_image_url or "",
            "calculated_unit_cost": b.calculated_unit_cost,
            "status": b.status,
            "created_at": b.created_at.isoformat() if b.created_at else "",
        }

    def _build_prep_batches_query(
        self,
        db: Session,
        branch_id: int,
        raw_item_id: int | None = None,
        prep_definition_id: int | None = None,
        search: str | None = None,
        only_wastage: bool = False,
    ):
        query = db.query(KitchenPrepBatch).join(
            KitchenPrepDefinition, KitchenPrepBatch.prep_definition_id == KitchenPrepDefinition.id
        ).filter(
            KitchenPrepBatch.branch_id == branch_id,
            KitchenPrepBatch.is_deleted == False,
        )
        if raw_item_id:
            query = query.filter(KitchenPrepDefinition.base_raw_item_id == raw_item_id)
        if prep_definition_id:
            query = query.filter(KitchenPrepBatch.prep_definition_id == prep_definition_id)
        if only_wastage:
            query = query.filter(KitchenPrepBatch.wastage_quantity > 0)
        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(
                (KitchenPrepDefinition.name.ilike(term)) |
                (KitchenPrepBatch.wastage_reason.ilike(term))
            )
        return query.order_by(KitchenPrepBatch.created_at.desc())

    def list_prep_batches(
        self,
        db: Session,
        branch_id: int,
        raw_item_id: int | None = None,
        prep_definition_id: int | None = None,
        search: str | None = None,
        only_wastage: bool = False,
    ) -> list[dict]:
        query = self._build_prep_batches_query(
            db,
            branch_id,
            raw_item_id=raw_item_id,
            prep_definition_id=prep_definition_id,
            search=search,
            only_wastage=only_wastage,
        )
        batches = query.all()
        return [self._format_prep_batch_dict(b) for b in batches]

    def list_prep_batches_paginated(
        self,
        db: Session,
        branch_id: int,
        raw_item_id: int | None = None,
        prep_definition_id: int | None = None,
        search: str | None = None,
        only_wastage: bool = False,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[int, list[dict]]:
        query = self._build_prep_batches_query(
            db,
            branch_id,
            raw_item_id=raw_item_id,
            prep_definition_id=prep_definition_id,
            search=search,
            only_wastage=only_wastage,
        )
        total = query.count()
        batches = query.offset(skip).limit(limit).all()
        return total, [self._format_prep_batch_dict(b) for b in batches]

    # ----------------- Product Recipe Operations -----------------
    def get_product_recipe(
        self,
        db: Session,
        product_id: int,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> list[dict]:
        prod = db.query(Product).filter(Product.id == product_id, Product.is_deleted == False).first()
        if not prod:
            raise NotFoundException("Product not found")
        if not is_super_admin and restaurant_id is not None and prod.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to view recipe for this product")

        items = db.query(ProductRecipeItem).filter(
            ProductRecipeItem.product_id == product_id,
            ProductRecipeItem.is_deleted == False
        ).all()

        results = []
        for it in items:
            inv = it.inventory_item
            uom = it.uom
            # Calculate cost factoring in UOM conversion and wastage
            base_unit_cost = inv.unit_cost if inv else Decimal("0.00")
            # Quantity adjusted for UOM conversion factor (e.g. 100g = 0.1kg if item costed per kg)
            conversion = uom.conversion_factor if uom else Decimal("1.0000")
            effective_qty = it.quantity * conversion
            waste_multiplier = Decimal("1.0") + (it.wastage_factor_percent / Decimal("100.0"))
            calculated_cost = effective_qty * base_unit_cost * waste_multiplier

            results.append({
                "id": it.id,
                "product_id": it.product_id,
                "inventory_item_id": it.inventory_item_id,
                "inventory_item_name": inv.name if inv else None,
                "inventory_item_type": inv.item_type if inv else None,
                "uom_id": it.uom_id,
                "uom_symbol": uom.symbol if uom else None,
                "quantity": it.quantity,
                "wastage_factor_percent": it.wastage_factor_percent,
                "unit_cost_at_time": base_unit_cost,
                "calculated_ingredient_cost": round(calculated_cost, 2),
            })
        return results

    def save_product_recipe(
        self,
        db: Session,
        product_id: int,
        payload: ProductRecipeSaveRequest,
        restaurant_id: int | None = None,
        is_super_admin: bool = False,
    ) -> list[dict]:
        prod = db.query(Product).filter(Product.id == product_id, Product.is_deleted == False).first()
        if not prod:
            raise NotFoundException("Product not found")
        if not is_super_admin and restaurant_id is not None and prod.restaurant_id != restaurant_id:
            raise AuthorizationException("Not authorized to modify recipe for this product")
        if prod.product_type == "BEVERAGE" and not bool(getattr(prod, "requires_recipe", True)):
            raise BadRequestException("Mixology recipes are disabled for this direct-sale beverage.")

        # Soft delete existing recipe items
        db.query(ProductRecipeItem).filter(
            ProductRecipeItem.product_id == product_id,
            ProductRecipeItem.is_deleted == False
        ).update({"is_deleted": True})

        # Add new recipe items
        for ing in payload.ingredients:
            recipe_item = ProductRecipeItem(
                product_id=product_id,
                inventory_item_id=ing.inventory_item_id,
                uom_id=ing.uom_id,
                quantity=ing.quantity,
                wastage_factor_percent=ing.wastage_factor_percent or Decimal("0.00"),
            )
            db.add(recipe_item)

        db.commit()
        return self.get_product_recipe(db, product_id, restaurant_id=restaurant_id, is_super_admin=is_super_admin)

    def deduct_inventory_for_order(
        self,
        db: Session,
        branch_id: int,
        order_items: list[dict],
        order_ref: str = "",
        commit: bool = True,
    ) -> list[dict]:
        """
        Deducts raw, retail, and liquid bar inventory based on ProductRecipeItem configurations.
        Handles both 1:1 retail items (e.g. cans/bottles) and liquid cocktail/mocktail dispense units (e.g. ml).
        Automatically unrolls/depletes FIFO batches and updates continuous stock.
        """
        deductions = []

        def _apply_deduction(
            raw_item: InventoryItem | None,
            uom_id: int | None,
            uom_symbol: str | None,
            base_qty: Decimal,
            wastage_percent: Decimal,
            note_prefix: str = "Order deduction",
        ) -> None:
            if not raw_item or raw_item.is_deleted or base_qty <= Decimal("0"):
                return

            # Check if a Global Bar Dispense Rule is configured for this beverage/item
            target_item = raw_item
            bar_rule = db.query(BarDispenseRule).filter(
                BarDispenseRule.branch_id == branch_id,
                BarDispenseRule.is_active == True,
                BarDispenseRule.is_deleted == False,
                (
                    (BarDispenseRule.primary_inventory_item_id == raw_item.id) |
                    (BarDispenseRule.fallback_inventory_item_id == raw_item.id) |
                    (BarDispenseRule.beverage_name == raw_item.name)
                )
            ).first()

            if bar_rule and bar_rule.primary_inventory_item:
                primary = bar_rule.primary_inventory_item
                fallback = bar_rule.fallback_inventory_item
                if primary.current_stock > Decimal("0") or not fallback or fallback.current_stock <= Decimal("0"):
                    target_item = primary
                else:
                    target_item = fallback

            waste_multiplier = Decimal("1.0") + ((wastage_percent or Decimal("0")) / Decimal("100.0"))
            needed_qty = base_qty * waste_multiplier

            if target_item.pack_size and target_item.pack_size > Decimal("0"):
                if uom_id == target_item.dispense_uom_id or (uom_symbol and uom_symbol.lower() in ["ml", "cl", "oz"]):
                    needed_qty = needed_qty / target_item.pack_size

            target_item.current_stock -= needed_qty
            if target_item.item_type == InventoryItemType.PREPARED_ITEM.value:
                prep_def = db.query(KitchenPrepDefinition).filter(
                    KitchenPrepDefinition.output_item_id == target_item.id,
                    KitchenPrepDefinition.is_deleted == False
                ).first()
                if prep_def:
                    prep_def.current_stock = target_item.current_stock

            active_batches = db.query(RawInventoryBatch).filter(
                RawInventoryBatch.inventory_item_id == target_item.id,
                RawInventoryBatch.branch_id == branch_id,
                RawInventoryBatch.status == BatchStatus.ACTIVE.value,
                RawInventoryBatch.quantity_remaining > Decimal("0"),
                RawInventoryBatch.is_deleted == False,
            ).order_by(
                RawInventoryBatch.expiry_date.asc().nullslast(),
                RawInventoryBatch.received_date.asc(),
            ).all()

            remaining_to_deplete = needed_qty
            for b in active_batches:
                if remaining_to_deplete <= Decimal("0"):
                    break
                if b.quantity_remaining <= remaining_to_deplete:
                    remaining_to_deplete -= b.quantity_remaining
                    b.quantity_remaining = Decimal("0")
                    b.status = BatchStatus.DEPLETED.value
                else:
                    b.quantity_remaining -= remaining_to_deplete
                    remaining_to_deplete = Decimal("0")

            tx = InventoryTransaction(
                inventory_item_id=target_item.id,
                branch_id=branch_id,
                transaction_type=InventoryTransactionType.SALE_DEDUCTION.value,
                quantity_delta=-needed_qty,
                unit_cost_at_time=target_item.unit_cost,
                reference_id=order_ref,
                notes=f"{note_prefix} ({order_ref})" + (f" [Bar Rule: {bar_rule.beverage_name}]" if bar_rule else ""),
            )
            db.add(tx)
            deductions.append({
                "inventory_item_id": target_item.id,
                "item_name": target_item.name,
                "quantity_deducted": float(needed_qty),
            })

        from app.models.modifier import ModifierOption

        for item in order_items:
            product_id = item.get("product_id")
            order_qty = Decimal(str(item.get("quantity", 1)))
            if not product_id or order_qty <= Decimal("0"):
                continue

            recipes = db.query(ProductRecipeItem).filter(
                ProductRecipeItem.product_id == product_id,
                ProductRecipeItem.is_deleted == False,
            ).all()

            for r in recipes:
                _apply_deduction(
                    raw_item=r.inventory_item,
                    uom_id=r.uom_id,
                    uom_symbol=r.uom.symbol if r.uom else None,
                    base_qty=r.quantity * order_qty,
                    wastage_percent=r.wastage_factor_percent,
                    note_prefix="Order deduction",
                )

            # Optional modifier / add-on inventory deductions
            for mod in item.get("modifiers") or []:
                opt_id = mod.get("modifier_option_id")
                mod_qty = Decimal(str(mod.get("quantity", 1)))
                if not opt_id or mod_qty <= Decimal("0"):
                    continue
                opt = db.query(ModifierOption).filter(
                    ModifierOption.id == opt_id,
                    ModifierOption.is_deleted == False,
                ).first()
                if not opt or not opt.inventory_item_id or not opt.quantity:
                    continue
                _apply_deduction(
                    raw_item=opt.inventory_item,
                    uom_id=opt.uom_id,
                    uom_symbol=opt.uom.symbol if opt.uom else None,
                    base_qty=Decimal(str(opt.quantity)) * mod_qty * order_qty,
                    wastage_percent=opt.wastage_factor_percent or Decimal("0"),
                    note_prefix=f"Modifier deduction: {opt.name}",
                )

        if commit:
            db.commit()
        return deductions

    def restore_inventory_for_voided_order(
        self,
        db: Session,
        branch_id: int,
        order_ref: str,
        commit: bool = False,
    ) -> list[dict]:
        """Restores stock quantities for all SALE_DEDUCTION transactions tied to a voided order."""
        deduction_txs = (
            db.query(InventoryTransaction)
            .filter(
                InventoryTransaction.branch_id == branch_id,
                InventoryTransaction.transaction_type == InventoryTransactionType.SALE_DEDUCTION.value,
                InventoryTransaction.reference_id == order_ref,
                InventoryTransaction.is_deleted.is_(False),
            )
            .all()
        )
        restored: list[dict] = []
        for tx in deduction_txs:
            qty_to_restore = abs(Decimal(str(tx.quantity_delta or 0)))
            if qty_to_restore <= 0:
                continue
            item = (
                db.query(InventoryItem)
                .filter(InventoryItem.id == tx.inventory_item_id, InventoryItem.is_deleted.is_(False))
                .first()
            )
            if item:
                item.current_stock = Decimal(str(item.current_stock or 0)) + qty_to_restore
                latest_batch = (
                    db.query(RawInventoryBatch)
                    .filter(
                        RawInventoryBatch.inventory_item_id == item.id,
                        RawInventoryBatch.is_deleted.is_(False),
                    )
                    .order_by(RawInventoryBatch.created_at.desc())
                    .first()
                )
                if latest_batch:
                    latest_batch.quantity_remaining = (
                        Decimal(str(latest_batch.quantity_remaining or 0)) + qty_to_restore
                    )
                    if latest_batch.status == BatchStatus.DEPLETED.value and latest_batch.quantity_remaining > 0:
                        latest_batch.status = BatchStatus.ACTIVE.value

                restore_tx = InventoryTransaction(
                    inventory_item_id=item.id,
                    branch_id=branch_id,
                    transaction_type=InventoryTransactionType.MANUAL_ADJUSTMENT.value,
                    quantity_delta=qty_to_restore,
                    unit_cost_at_time=tx.unit_cost_at_time,
                    reference_id=order_ref,
                    notes=f"Restored from voided order ({order_ref})",
                )
                db.add(restore_tx)
                restored.append({
                    "inventory_item_id": item.id,
                    "item_name": item.name,
                    "quantity_restored": float(qty_to_restore),
                })

        if commit:
            db.commit()
        return restored

    # ----------------- Bar Dispense Rules CRUD -----------------
    def _format_bar_dispense_rule_dict(self, rule: BarDispenseRule) -> dict:
        p_item = rule.primary_inventory_item
        f_item = rule.fallback_inventory_item
        return {
            "id": rule.id,
            "restaurant_id": rule.restaurant_id,
            "branch_id": rule.branch_id,
            "beverage_name": rule.beverage_name,
            "brand_group": rule.brand_group or "",
            "primary_inventory_item_id": rule.primary_inventory_item_id,
            "fallback_inventory_item_id": rule.fallback_inventory_item_id,
            "shot_single_ml": float(rule.shot_single_ml),
            "shot_double_ml": float(rule.shot_double_ml),
            "custom_shots": rule.custom_shots or [],
            "notes": rule.notes or "",
            "is_active": rule.is_active,
            "primary_item_name": p_item.name if p_item else None,
            "primary_pack_size": float(p_item.pack_size) if p_item and p_item.pack_size else None,
            "primary_uom_symbol": p_item.uom.symbol if p_item and p_item.uom else None,
            "primary_dispense_uom_symbol": p_item.dispense_uom_symbol if p_item else None,
            "primary_bottle_breakdown": p_item.bottle_breakdown if p_item else None,
            "fallback_item_name": f_item.name if f_item else None,
            "fallback_pack_size": float(f_item.pack_size) if f_item and f_item.pack_size else None,
            "fallback_uom_symbol": f_item.uom.symbol if f_item and f_item.uom else None,
            "fallback_bottle_breakdown": f_item.bottle_breakdown if f_item else None,
            "created_at": rule.created_at.isoformat() if rule.created_at else None,
        }

    def create_bar_dispense_rule(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        payload: BarDispenseRuleCreate,
    ) -> dict:
        primary_item = db.query(InventoryItem).filter(
            InventoryItem.id == payload.primary_inventory_item_id,
            InventoryItem.branch_id == branch_id,
            InventoryItem.is_deleted == False,
        ).first()
        if not primary_item:
            raise NotFoundException("Primary inventory item not found")

        if payload.fallback_inventory_item_id:
            fallback_item = db.query(InventoryItem).filter(
                InventoryItem.id == payload.fallback_inventory_item_id,
                InventoryItem.branch_id == branch_id,
                InventoryItem.is_deleted == False,
            ).first()
            if not fallback_item:
                raise NotFoundException("Fallback inventory item not found")

        rule = BarDispenseRule(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            beverage_name=payload.beverage_name.strip(),
            brand_group=payload.brand_group.strip() if payload.brand_group else "",
            primary_inventory_item_id=payload.primary_inventory_item_id,
            fallback_inventory_item_id=payload.fallback_inventory_item_id,
            shot_single_ml=payload.shot_single_ml,
            shot_double_ml=payload.shot_double_ml,
            custom_shots=[
                {"name": s.name.strip(), "volume_ml": float(s.volume_ml)}
                for s in (payload.custom_shots or [])
            ],
            notes=payload.notes or "",
            is_active=payload.is_active,
        )
        db.add(rule)
        db.commit()
        db.refresh(rule)
        return self._format_bar_dispense_rule_dict(rule)

    def list_bar_dispense_rules(
        self,
        db: Session,
        branch_id: int,
    ) -> list[dict]:
        rules = db.query(BarDispenseRule).filter(
            BarDispenseRule.branch_id == branch_id,
            BarDispenseRule.is_deleted == False,
        ).order_by(BarDispenseRule.beverage_name.asc()).all()
        return [self._format_bar_dispense_rule_dict(r) for r in rules]

    def update_bar_dispense_rule(
        self,
        db: Session,
        rule_id: int,
        payload: BarDispenseRuleUpdate,
    ) -> dict:
        rule = db.query(BarDispenseRule).filter(
            BarDispenseRule.id == rule_id,
            BarDispenseRule.is_deleted == False,
        ).first()
        if not rule:
            raise NotFoundException("Bar dispense rule not found")

        if payload.beverage_name is not None:
            rule.beverage_name = payload.beverage_name.strip()
        if payload.brand_group is not None:
            rule.brand_group = payload.brand_group.strip()
        if payload.primary_inventory_item_id is not None:
            primary_item = db.query(InventoryItem).filter(
                InventoryItem.id == payload.primary_inventory_item_id,
                InventoryItem.branch_id == rule.branch_id,
                InventoryItem.is_deleted == False,
            ).first()
            if not primary_item:
                raise NotFoundException("Primary inventory item not found")
            rule.primary_inventory_item_id = payload.primary_inventory_item_id
        if payload.fallback_inventory_item_id is not None:
            rule.fallback_inventory_item_id = payload.fallback_inventory_item_id
        if payload.shot_single_ml is not None:
            rule.shot_single_ml = payload.shot_single_ml
        if payload.shot_double_ml is not None:
            rule.shot_double_ml = payload.shot_double_ml
        if payload.custom_shots is not None:
            rule.custom_shots = [
                {"name": s.name.strip(), "volume_ml": float(s.volume_ml)}
                for s in payload.custom_shots
            ]
        if payload.notes is not None:
            rule.notes = payload.notes
        if payload.is_active is not None:
            rule.is_active = payload.is_active

        db.commit()
        db.refresh(rule)
        return self._format_bar_dispense_rule_dict(rule)

    def delete_bar_dispense_rule(
        self,
        db: Session,
        rule_id: int,
    ) -> None:
        rule = db.query(BarDispenseRule).filter(
            BarDispenseRule.id == rule_id,
            BarDispenseRule.is_deleted == False,
        ).first()
        if not rule:
            raise NotFoundException("Bar dispense rule not found")
        rule.is_deleted = True
        db.commit()

    def generate_pos_shot_items_from_rule(
        self,
        db: Session,
        rule_id: int,
        payload,
    ) -> dict:
        from app.models.menu import Menu, MenuItem
        from app.models.product import Product
        from app.services.product_service import ProductService

        rule = db.query(BarDispenseRule).filter(
            BarDispenseRule.id == rule_id,
            BarDispenseRule.is_deleted == False,
        ).first()
        if not rule:
            raise NotFoundException("Bar dispense rule not found")

        primary = rule.primary_inventory_item
        if not primary:
            raise BadRequestException("Bar dispense rule has no primary bottle item")

        target_cat_id = payload.category_id
        if not target_cat_id and primary.linked_product_id:
            linked_prod = db.query(Product).filter(
                Product.id == primary.linked_product_id,
                Product.is_deleted == False,
            ).first()
            if linked_prod:
                target_cat_id = linked_prod.category_id
        if not target_cat_id:
            target_cat_id = ProductService.resolve_or_create_beverage_category(
                db, restaurant_id=rule.restaurant_id, branch_id=rule.branch_id
            )

        ml_uom_id = primary.dispense_uom_id
        if not ml_uom_id:
            ml_uom = db.query(UnitOfMeasure).filter(
                UnitOfMeasure.symbol.ilike("ml"),
                UnitOfMeasure.is_deleted == False,
            ).first()
            ml_uom_id = ml_uom.id if ml_uom else primary.uom_id

        if payload.menu_id:
            target_menu = db.query(Menu).filter(
                Menu.id == payload.menu_id,
                Menu.branch_id == rule.branch_id,
                Menu.is_deleted == False,
            ).first()
        else:
            target_menu = db.query(Menu).filter(
                Menu.branch_id == rule.branch_id,
                Menu.is_deleted == False,
            ).order_by(Menu.id.asc()).first()

        cleaned_stations = [
            str(s).strip().upper()
            for s in (payload.print_stations or [])
            if str(s).strip()
        ]

        created_count = 0
        updated_count = 0
        results: list[dict] = []

        for shot in payload.shots:
            vol_label = (
                f"{int(shot.volume_ml)}ml"
                if shot.volume_ml == int(shot.volume_ml)
                else f"{shot.volume_ml}ml"
            )
            product_name = f"{rule.beverage_name} - {shot.name} ({vol_label})"
            existing = db.query(Product).filter(
                Product.restaurant_id == rule.restaurant_id,
                Product.branch_id == rule.branch_id,
                Product.name == product_name,
                Product.product_type == "BEVERAGE",
                Product.is_deleted == False,
            ).first()

            if existing:
                prod = existing
                prod.category_id = target_cat_id
                prod.requires_recipe = True
                prod.available = True
                if cleaned_stations:
                    prod.print_stations = cleaned_stations
                    prod.print_station = cleaned_stations[0]
                updated_count += 1
            else:
                prod = Product(
                    restaurant_id=rule.restaurant_id,
                    branch_id=rule.branch_id,
                    category_id=target_cat_id,
                    name=product_name,
                    product_type="BEVERAGE",
                    requires_recipe=True,
                    print_stations=cleaned_stations,
                    print_station=cleaned_stations[0] if cleaned_stations else None,
                    description=f"{vol_label} pour from {primary.name}",
                    prep_time="2-3 mins",
                    available=True,
                )
                db.add(prod)
                db.flush()
                created_count += 1

            db.query(ProductRecipeItem).filter(
                ProductRecipeItem.product_id == prod.id,
                ProductRecipeItem.is_deleted == False,
            ).update({"is_deleted": True})
            db.add(
                ProductRecipeItem(
                    product_id=prod.id,
                    inventory_item_id=primary.id,
                    uom_id=ml_uom_id,
                    quantity=shot.volume_ml,
                    wastage_factor_percent=Decimal("0.00"),
                )
            )

            if target_menu and shot.price is not None and shot.price > 0:
                menu_item = db.query(MenuItem).filter(
                    MenuItem.menu_id == target_menu.id,
                    MenuItem.product_id == prod.id,
                    MenuItem.is_deleted == False,
                ).first()
                if menu_item:
                    menu_item.price = shot.price
                    menu_item.available = True
                else:
                    db.add(
                        MenuItem(
                            restaurant_id=rule.restaurant_id,
                            branch_id=rule.branch_id,
                            menu_id=target_menu.id,
                            product_id=prod.id,
                            category_id=target_cat_id,
                            price=shot.price,
                            available=True,
                        )
                    )

            results.append({
                "id": prod.id,
                "name": prod.name,
                "volume_ml": float(shot.volume_ml),
                "price": float(shot.price) if shot.price is not None else None,
                "menu_id": target_menu.id if (target_menu and shot.price is not None and shot.price > 0) else None,
            })

        db.commit()
        return {
            "created_count": created_count,
            "updated_count": updated_count,
            "menu_name": target_menu.name if target_menu else None,
            "items": results,
        }
