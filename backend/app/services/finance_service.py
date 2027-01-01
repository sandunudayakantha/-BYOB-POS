from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.models.branch import Branch
from app.models.enums import InventoryTransactionType, UserRole
from app.models.finance import FinanceCategory, FinanceEntry
from app.models.inventory import InventoryTransaction
from app.models.pos import PosOrder
from app.models.user import User
from app.schemas.finance import (
    CategoryBreakdownItem,
    DailyProfitPoint,
    FinanceCategoryCreate,
    FinanceEntryCreate,
    FinanceEntryResponse,
    FinanceEntryUpdate,
    FinanceSettleRequest,
    ProfitReportResponse,
)


def _derive_payment_status(payment_method: str) -> str:
    method = (payment_method or "CASH").upper()
    if method == "CREDIT":
        return "UNPAID"
    if method == "CHEQUE":
        return "PENDING"
    return "PAID"


class FinanceService:
    def _resolve_restaurant_id(self, db: Session, user: User) -> int:
        if user.restaurant_id:
            return user.restaurant_id
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Restaurant context is required for finance operations",
        )

    def _validate_branch_access(
        self, db: Session, user: User, restaurant_id: int, branch_id: Optional[int]
    ) -> Optional[int]:
        if user.role == UserRole.BRANCH_MANAGER.value:
            if not user.branch_id:
                raise HTTPException(status_code=403, detail="Manager has no assigned branch")
            if branch_id and branch_id != user.branch_id:
                raise HTTPException(status_code=403, detail="Cannot access another branch")
            return user.branch_id

        if branch_id is not None:
            branch = (
                db.query(Branch)
                .filter(
                    Branch.id == branch_id,
                    Branch.restaurant_id == restaurant_id,
                    Branch.is_deleted == False,
                )
                .first()
            )
            if not branch:
                raise HTTPException(status_code=404, detail="Branch not found")
        return branch_id

    # ----------------- Categories -----------------
    def list_categories(
        self, db: Session, user: User, entry_type: Optional[str] = None
    ) -> list[FinanceCategory]:
        restaurant_id = self._resolve_restaurant_id(db, user)
        q = db.query(FinanceCategory).filter(
            FinanceCategory.restaurant_id == restaurant_id,
            FinanceCategory.is_deleted == False,
        )
        if entry_type:
            q = q.filter(FinanceCategory.entry_type == entry_type.upper())
        return q.order_by(FinanceCategory.entry_type.asc(), FinanceCategory.name.asc()).all()

    def get_or_create_category(
        self, db: Session, restaurant_id: int, name: str, entry_type: str
    ) -> FinanceCategory:
        existing = (
            db.query(FinanceCategory)
            .filter(
                FinanceCategory.restaurant_id == restaurant_id,
                FinanceCategory.entry_type == entry_type,
                FinanceCategory.name.ilike(name.strip()),
                FinanceCategory.is_deleted == False,
            )
            .first()
        )
        if existing:
            return existing
        cat = FinanceCategory(
            restaurant_id=restaurant_id,
            name=name.strip(),
            entry_type=entry_type,
            is_active=True,
        )
        db.add(cat)
        db.flush()
        return cat

    def create_category(
        self, db: Session, user: User, payload: FinanceCategoryCreate
    ) -> FinanceCategory:
        restaurant_id = self._resolve_restaurant_id(db, user)
        cat = self.get_or_create_category(db, restaurant_id, payload.name, payload.entry_type)
        db.commit()
        db.refresh(cat)
        return cat

    def delete_category(self, db: Session, user: User, category_id: int) -> None:
        restaurant_id = self._resolve_restaurant_id(db, user)
        cat = (
            db.query(FinanceCategory)
            .filter(
                FinanceCategory.id == category_id,
                FinanceCategory.restaurant_id == restaurant_id,
                FinanceCategory.is_deleted == False,
            )
            .first()
        )
        if not cat:
            raise HTTPException(status_code=404, detail="Finance category not found")

        in_use = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.category_id == category_id,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )
        if in_use:
            raise HTTPException(
                status_code=400,
                detail="Cannot delete category with existing entries; delete or reassign entries first",
            )
        cat.is_deleted = True
        cat.deleted_at = datetime.now(timezone.utc)
        db.commit()

    # ----------------- Inventory Purchase Expense Auto-Link -----------------
    def record_inventory_purchase_expense(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        batch_id: int,
        item_name: str,
        batch_number: str,
        total_cost: Decimal,
        entry_date: date,
        payment_method: str = "CASH",
        cheque_no: str = "",
        due_date: Optional[date] = None,
        notes: str = "",
    ) -> Optional[FinanceEntry]:
        if total_cost <= Decimal("0"):
            return None
        cat = self.get_or_create_category(db, restaurant_id, "Inventory Purchases", "EXPENSE")
        method = (payment_method or "CASH").upper()
        p_status = _derive_payment_status(method)
        entry = FinanceEntry(
            restaurant_id=restaurant_id,
            branch_id=branch_id,
            category_id=cat.id,
            entry_type="EXPENSE",
            title=f"Stock Purchase: {item_name}",
            amount=round(total_cost, 2),
            amount_paid=round(total_cost, 2) if p_status == "PAID" else Decimal("0.00"),
            payment_method=method,
            payment_status=p_status,
            entry_date=entry_date,
            due_date=due_date,
            cheque_no=(cheque_no or "").strip(),
            paid_at=datetime.now(timezone.utc) if p_status == "PAID" else None,
            settled_method=method if p_status == "PAID" else None,
            source_type="INVENTORY_PURCHASE",
            source_id=batch_id,
            reference_no=batch_number,
            notes=notes or f"Auto-recorded from inventory batch {batch_number}",
        )
        db.add(entry)
        return entry

    # ----------------- Entries -----------------
    def _to_entry_response(self, entry: FinanceEntry) -> FinanceEntryResponse:
        amt = float(entry.amount or 0)
        paid = float(entry.amount_paid or 0)
        rem = max(0.0, round(amt - paid, 2))
        return FinanceEntryResponse(
            id=entry.id,
            restaurant_id=entry.restaurant_id,
            branch_id=entry.branch_id,
            branch_name=entry.branch.name if entry.branch else "All / Head Office",
            category_id=entry.category_id,
            category_name=entry.category.name if entry.category else "Uncategorized",
            entry_type=entry.entry_type,
            title=entry.title,
            amount=amt,
            amount_paid=paid,
            remaining_amount=rem,
            payment_method=entry.payment_method,
            payment_status=entry.payment_status or "PAID",
            entry_date=entry.entry_date,
            due_date=entry.due_date,
            cheque_no=entry.cheque_no or "",
            paid_at=entry.paid_at,
            settled_method=entry.settled_method,
            source_type=entry.source_type or "MANUAL",
            source_id=entry.source_id,
            reference_no=entry.reference_no or "",
            notes=entry.notes or "",
            created_by_name=entry.created_by.name if entry.created_by else None,
            created_at=entry.created_at,
        )

    def _load_entry_response(self, db: Session, entry_id: int) -> FinanceEntryResponse:
        loaded = (
            db.query(FinanceEntry)
            .options(
                joinedload(FinanceEntry.category),
                joinedload(FinanceEntry.branch),
                joinedload(FinanceEntry.created_by),
            )
            .filter(FinanceEntry.id == entry_id)
            .first()
        )
        return self._to_entry_response(loaded)

    def list_entries(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        entry_type: Optional[str] = None,
        category_id: Optional[int] = None,
        payment_status: Optional[str] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
        skip: int = 0,
        limit: Optional[int] = None,
    ) -> list[FinanceEntryResponse] | tuple[int, list[FinanceEntryResponse]]:
        restaurant_id = self._resolve_restaurant_id(db, user)
        resolved_branch_id = self._validate_branch_access(db, user, restaurant_id, branch_id)

        q = (
            db.query(FinanceEntry)
            .options(
                joinedload(FinanceEntry.category),
                joinedload(FinanceEntry.branch),
                joinedload(FinanceEntry.created_by),
            )
            .filter(
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.is_deleted == False,
            )
        )
        if resolved_branch_id is not None:
            q = q.filter(FinanceEntry.branch_id == resolved_branch_id)
        if entry_type:
            q = q.filter(FinanceEntry.entry_type == entry_type.upper())
        if category_id:
            q = q.filter(FinanceEntry.category_id == category_id)
        if payment_status:
            q = q.filter(FinanceEntry.payment_status == payment_status.upper())
        if date_from:
            q = q.filter(FinanceEntry.entry_date >= date_from)
        if date_to:
            q = q.filter(FinanceEntry.entry_date <= date_to)

        ordered = q.order_by(FinanceEntry.entry_date.desc(), FinanceEntry.id.desc())
        if limit is not None:
            total = ordered.count()
            entries = ordered.offset(skip).limit(limit).all()
            return total, [self._to_entry_response(e) for e in entries]
        entries = ordered.all()
        return [self._to_entry_response(e) for e in entries]

    def create_entry(
        self, db: Session, user: User, payload: FinanceEntryCreate
    ) -> FinanceEntryResponse:
        restaurant_id = self._resolve_restaurant_id(db, user)
        resolved_branch_id = self._validate_branch_access(db, user, restaurant_id, payload.branch_id)

        cat = (
            db.query(FinanceCategory)
            .filter(
                FinanceCategory.id == payload.category_id,
                FinanceCategory.restaurant_id == restaurant_id,
                FinanceCategory.is_deleted == False,
            )
            .first()
        )
        if not cat:
            raise HTTPException(status_code=404, detail="Finance category not found")
        if cat.entry_type != payload.entry_type:
            raise HTTPException(
                status_code=400,
                detail=f"Category '{cat.name}' belongs to {cat.entry_type}, not {payload.entry_type}",
            )

        p_status = _derive_payment_status(payload.payment_method)
        amt_dec = Decimal(str(round(payload.amount, 2)))
        entry = FinanceEntry(
            restaurant_id=restaurant_id,
            branch_id=resolved_branch_id,
            category_id=cat.id,
            entry_type=payload.entry_type,
            title=payload.title.strip(),
            amount=amt_dec,
            amount_paid=amt_dec if p_status == "PAID" else Decimal("0.00"),
            payment_method=payload.payment_method,
            payment_status=p_status,
            entry_date=payload.entry_date,
            due_date=payload.due_date,
            cheque_no=payload.cheque_no.strip(),
            paid_at=datetime.now(timezone.utc) if p_status == "PAID" else None,
            settled_method=payload.payment_method if p_status == "PAID" else None,
            source_type="MANUAL",
            reference_no=payload.reference_no.strip(),
            notes=payload.notes.strip(),
            created_by_id=user.id,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return self._load_entry_response(db, entry.id)

    def update_entry(
        self, db: Session, user: User, entry_id: int, payload: FinanceEntryUpdate
    ) -> FinanceEntryResponse:
        restaurant_id = self._resolve_restaurant_id(db, user)
        entry = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.id == entry_id,
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )
        if not entry:
            raise HTTPException(status_code=404, detail="Finance entry not found")

        if user.role == UserRole.BRANCH_MANAGER.value and entry.branch_id != user.branch_id:
            raise HTTPException(status_code=403, detail="Cannot edit another branch's entry")

        data = payload.model_dump(exclude_unset=True)
        if "branch_id" in data:
            entry.branch_id = self._validate_branch_access(db, user, restaurant_id, data["branch_id"])
        if "category_id" in data:
            cat = (
                db.query(FinanceCategory)
                .filter(
                    FinanceCategory.id == data["category_id"],
                    FinanceCategory.restaurant_id == restaurant_id,
                    FinanceCategory.is_deleted == False,
                )
                .first()
            )
            if not cat:
                raise HTTPException(status_code=404, detail="Finance category not found")
            entry.category_id = cat.id
            entry.entry_type = cat.entry_type
        elif "entry_type" in data:
            entry.entry_type = data["entry_type"]

        if "title" in data and data["title"] is not None:
            entry.title = data["title"].strip()
        if "amount" in data and data["amount"] is not None:
            entry.amount = Decimal(str(round(data["amount"], 2)))
        if "payment_method" in data and data["payment_method"] is not None:
            entry.payment_method = data["payment_method"]
            if entry.payment_status != "PAID":
                entry.payment_status = _derive_payment_status(data["payment_method"])
                if entry.payment_status == "PAID":
                    entry.paid_at = datetime.now(timezone.utc)
                    entry.settled_method = data["payment_method"]
        if "entry_date" in data and data["entry_date"] is not None:
            entry.entry_date = data["entry_date"]
        if "due_date" in data:
            entry.due_date = data["due_date"]
        if "cheque_no" in data and data["cheque_no"] is not None:
            entry.cheque_no = data["cheque_no"].strip()
        if "reference_no" in data and data["reference_no"] is not None:
            entry.reference_no = data["reference_no"].strip()
        if "notes" in data and data["notes"] is not None:
            entry.notes = data["notes"].strip()

        db.commit()
        return self._load_entry_response(db, entry.id)

    def settle_entry(
        self, db: Session, user: User, entry_id: int, payload: FinanceSettleRequest
    ) -> FinanceEntryResponse:
        restaurant_id = self._resolve_restaurant_id(db, user)
        entry = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.id == entry_id,
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )
        if not entry:
            raise HTTPException(status_code=404, detail="Finance entry not found")
        if user.role == UserRole.BRANCH_MANAGER.value and entry.branch_id != user.branch_id:
            raise HTTPException(status_code=403, detail="Cannot settle another branch's entry")

        if payload.action == "BOUNCE":
            entry.payment_status = "BOUNCED"
            entry.amount_paid = Decimal("0.00")
            entry.paid_at = None
            entry.settled_method = None
            note_suffix = f"[BOUNCED {date.today().isoformat()}] {payload.notes.strip()}".strip()
            entry.notes = f"{entry.notes} | {note_suffix}".strip(" |")
            db.commit()
            return self._load_entry_response(db, entry.id)

        remaining = entry.amount - (entry.amount_paid or Decimal("0.00"))
        if remaining <= Decimal("0"):
            entry.payment_status = "PAID"
            db.commit()
            return self._load_entry_response(db, entry.id)

        pay_amt = (
            Decimal(str(round(payload.amount, 2)))
            if payload.amount is not None
            else remaining
        )
        if pay_amt > remaining:
            pay_amt = remaining

        entry.amount_paid = (entry.amount_paid or Decimal("0.00")) + pay_amt
        entry.payment_status = "PAID" if entry.amount_paid >= entry.amount else "PARTIAL"
        entry.paid_at = datetime.now(timezone.utc)
        entry.settled_method = payload.settled_method
        if payload.reference_no.strip():
            entry.reference_no = payload.reference_no.strip()
        if payload.notes.strip():
            entry.notes = f"{entry.notes} | {payload.notes.strip()}".strip(" |")
        db.commit()
        return self._load_entry_response(db, entry.id)

    def delete_entry(self, db: Session, user: User, entry_id: int) -> None:
        restaurant_id = self._resolve_restaurant_id(db, user)
        entry = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.id == entry_id,
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )
        if not entry:
            raise HTTPException(status_code=404, detail="Finance entry not found")
        if user.role == UserRole.BRANCH_MANAGER.value and entry.branch_id != user.branch_id:
            raise HTTPException(status_code=403, detail="Cannot delete another branch's entry")

        entry.is_deleted = True
        entry.deleted_at = datetime.now(timezone.utc)
        db.commit()

    # ----------------- Profit & Loss Report -----------------
    def get_profit_report(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
    ) -> ProfitReportResponse:
        restaurant_id = self._resolve_restaurant_id(db, user)
        resolved_branch_id = self._validate_branch_access(db, user, restaurant_id, branch_id)

        today = date.today()
        start_date = date_from or today.replace(day=1)
        end_date = date_to or today
        if end_date < start_date:
            start_date, end_date = end_date, start_date

        start_dt = datetime.combine(start_date, time.min).replace(tzinfo=timezone.utc)
        end_dt = datetime.combine(end_date, time.max).replace(tzinfo=timezone.utc)

        branch_q = db.query(Branch.id).filter(
            Branch.restaurant_id == restaurant_id,
            Branch.is_deleted == False,
        )
        if resolved_branch_id is not None:
            branch_q = branch_q.filter(Branch.id == resolved_branch_id)
        branch_ids = [b[0] for b in branch_q.all()]

        # 1. POS Paid Orders (Main Income)
        pos_orders = []
        if branch_ids:
            pos_orders = (
                db.query(PosOrder)
                .options(joinedload(PosOrder.items))
                .filter(
                    PosOrder.branch_id.in_(branch_ids),
                    PosOrder.status == "PAID",
                    PosOrder.is_deleted == False,
                    or_(
                        (PosOrder.business_date >= start_date)
                        & (PosOrder.business_date <= end_date),
                        (PosOrder.business_date.is_(None))
                        & (PosOrder.paid_at >= start_dt)
                        & (PosOrder.paid_at <= end_dt),
                    ),
                )
                .all()
            )

        pos_gross_sales = 0.0
        pos_discounts = 0.0
        pos_service_charges = 0.0
        pos_net_sales = 0.0
        food_sales = 0.0
        beverage_sales = 0.0
        cash_sales = 0.0
        card_sales = 0.0
        daily_pos: dict[str, float] = defaultdict(float)

        for o in pos_orders:
            sub = float(o.subtotal or 0)
            disc = float(o.discount_amount or 0)
            sc = float(o.service_charge_amount or 0)
            tot = float(o.total_amount or 0)
            pos_gross_sales += sub
            pos_discounts += disc
            pos_service_charges += sc
            pos_net_sales += tot
            if (o.payment_method or "").upper() == "CASH":
                cash_sales += tot
            elif (o.payment_method or "").upper() == "CARD":
                card_sales += tot

            order_day = (o.business_date or (o.paid_at or o.created_at).date()).isoformat()
            daily_pos[order_day] += tot

            for item in o.items:
                line = float(item.unit_price or 0) * float(item.quantity or 0)
                if (item.product_type_snapshot or "").upper() == "BEVERAGE":
                    beverage_sales += line
                else:
                    food_sales += line

        # 2. Inventory COGS (SALE_DEDUCTION) & Stock Purchases (PURCHASE_IN)
        cogs = 0.0
        stock_purchases = 0.0
        daily_cogs: dict[str, float] = defaultdict(float)

        if branch_ids:
            voided_refs = {
                row[0]
                for row in db.query(PosOrder.order_number)
                .filter(
                    PosOrder.branch_id.in_(branch_ids),
                    PosOrder.status == "VOIDED",
                    PosOrder.is_deleted == False,
                )
                .all()
                if row[0]
            }
            txs = (
                db.query(InventoryTransaction)
                .filter(
                    InventoryTransaction.branch_id.in_(branch_ids),
                    InventoryTransaction.is_deleted == False,
                    InventoryTransaction.created_at >= start_dt,
                    InventoryTransaction.created_at <= end_dt,
                    InventoryTransaction.transaction_type.in_(
                        [
                            InventoryTransactionType.SALE_DEDUCTION.value,
                            InventoryTransactionType.PURCHASE_IN.value,
                        ]
                    ),
                )
                .all()
            )
            for tx in txs:
                if (
                    tx.transaction_type == InventoryTransactionType.SALE_DEDUCTION.value
                    and tx.reference_id in voided_refs
                ):
                    continue
                cost = abs(float(tx.quantity_delta or 0)) * float(tx.unit_cost_at_time or 0)
                if tx.transaction_type == InventoryTransactionType.SALE_DEDUCTION.value:
                    cogs += cost
                    daily_cogs[tx.created_at.date().isoformat()] += cost
                elif tx.transaction_type == InventoryTransactionType.PURCHASE_IN.value:
                    stock_purchases += cost

        # 3. Finance Entries (Operating Expenses, Inventory Purchases & Other Income)
        entry_q = (
            db.query(FinanceEntry)
            .options(joinedload(FinanceEntry.category))
            .filter(
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.is_deleted == False,
                FinanceEntry.entry_date >= start_date,
                FinanceEntry.entry_date <= end_date,
            )
        )
        if resolved_branch_id is not None:
            entry_q = entry_q.filter(FinanceEntry.branch_id == resolved_branch_id)
        entries = entry_q.all()

        other_income = 0.0
        operating_expenses = 0.0
        inventory_purchases = 0.0
        daily_income: dict[str, float] = defaultdict(float)
        daily_expense: dict[str, float] = defaultdict(float)
        cat_totals: dict[tuple[int, str, str], list] = {}

        for e in entries:
            if e.source_type == "POS_DAILY_SALES":
                # POS orders are already aggregated directly from PosOrder in step 1
                continue
            amt = float(e.amount or 0)
            day_str = e.entry_date.isoformat()
            cat_name = e.category.name if e.category else "Uncategorized"
            key = (e.category_id, cat_name, e.entry_type)
            if key not in cat_totals:
                cat_totals[key] = [0.0, 0]
            cat_totals[key][0] += amt
            cat_totals[key][1] += 1

            if e.entry_type == "INCOME":
                other_income += amt
                daily_income[day_str] += amt
            else:
                if e.source_type == "INVENTORY_PURCHASE":
                    inventory_purchases += amt
                else:
                    operating_expenses += amt
                daily_expense[day_str] += amt

        # 4. Settlement-based Cash Flow (by paid_at inside [start_dt, end_dt])
        cash_other_income = 0.0
        cash_expenses = 0.0
        paid_q = db.query(FinanceEntry).filter(
            FinanceEntry.restaurant_id == restaurant_id,
            FinanceEntry.is_deleted == False,
            FinanceEntry.payment_status.in_(["PAID", "PARTIAL"]),
            FinanceEntry.paid_at >= start_dt,
            FinanceEntry.paid_at <= end_dt,
        )
        if resolved_branch_id is not None:
            paid_q = paid_q.filter(FinanceEntry.branch_id == resolved_branch_id)
        for pe in paid_q.all():
            if pe.source_type == "POS_DAILY_SALES":
                continue
            eff_method = (pe.settled_method or pe.payment_method or "CASH").upper()
            if eff_method != "CASH":
                continue
            paid_val = float(pe.amount_paid or pe.amount or 0)
            if pe.entry_type == "INCOME":
                cash_other_income += paid_val
            else:
                cash_expenses += paid_val

        # 5. Open Payables & AP Aging Alerts (across all unpaid/pending/partial/bounced entries)
        outstanding_payables = 0.0
        pending_cheques = 0.0
        overdue_payables = 0.0
        due_soon_payables = 0.0
        bounced_cheques = 0.0
        soon_cutoff = today + timedelta(days=7)

        open_q = db.query(FinanceEntry).filter(
            FinanceEntry.restaurant_id == restaurant_id,
            FinanceEntry.is_deleted == False,
            FinanceEntry.entry_type == "EXPENSE",
            FinanceEntry.payment_status.in_(["UNPAID", "PENDING", "PARTIAL", "BOUNCED"]),
        )
        if resolved_branch_id is not None:
            open_q = open_q.filter(FinanceEntry.branch_id == resolved_branch_id)
        for oe in open_q.all():
            rem = max(0.0, float(oe.amount or 0) - float(oe.amount_paid or 0))
            st = (oe.payment_status or "").upper()
            if st == "PENDING":
                pending_cheques += rem
            elif st == "BOUNCED":
                bounced_cheques += rem
                outstanding_payables += rem
            else:
                outstanding_payables += rem

            if oe.due_date:
                if oe.due_date < today:
                    overdue_payables += rem
                elif oe.due_date <= soon_cutoff:
                    due_soon_payables += rem

        total_revenue = pos_net_sales + other_income
        total_expenses = operating_expenses + inventory_purchases
        gross_profit = total_revenue - cogs
        net_profit = total_revenue - total_expenses
        gross_margin = (gross_profit / total_revenue * 100.0) if total_revenue > 0 else 0.0
        net_margin = (net_profit / total_revenue * 100.0) if total_revenue > 0 else 0.0
        net_cash_flow = cash_sales + cash_other_income - cash_expenses

        expense_breakdown = sorted(
            [
                CategoryBreakdownItem(
                    category_id=k[0],
                    category_name=k[1],
                    entry_type=k[2],
                    total_amount=round(v[0], 2),
                    count=v[1],
                )
                for k, v in cat_totals.items()
                if k[2] == "EXPENSE"
            ],
            key=lambda x: x.total_amount,
            reverse=True,
        )
        income_breakdown = sorted(
            [
                CategoryBreakdownItem(
                    category_id=k[0],
                    category_name=k[1],
                    entry_type=k[2],
                    total_amount=round(v[0], 2),
                    count=v[1],
                )
                for k, v in cat_totals.items()
                if k[2] == "INCOME"
            ],
            key=lambda x: x.total_amount,
            reverse=True,
        )

        daily_series: list[DailyProfitPoint] = []
        cursor = start_date
        while cursor <= end_date:
            d_str = cursor.isoformat()
            d_pos = daily_pos[d_str]
            d_inc = daily_income[d_str]
            d_rev = d_pos + d_inc
            d_cogs = daily_cogs[d_str]
            d_exp = daily_expense[d_str]
            daily_series.append(
                DailyProfitPoint(
                    date=d_str,
                    pos_sales=round(d_pos, 2),
                    other_income=round(d_inc, 2),
                    total_revenue=round(d_rev, 2),
                    cogs=round(d_cogs, 2),
                    expenses=round(d_exp, 2),
                    net_profit=round(d_rev - d_exp, 2),
                )
            )
            cursor += timedelta(days=1)

        return ProfitReportResponse(
            date_from=start_date,
            date_to=end_date,
            branch_id=resolved_branch_id,
            total_orders=len(pos_orders),
            pos_gross_sales=round(pos_gross_sales, 2),
            pos_discounts=round(pos_discounts, 2),
            pos_service_charges=round(pos_service_charges, 2),
            pos_net_sales=round(pos_net_sales, 2),
            food_sales=round(food_sales, 2),
            beverage_sales=round(beverage_sales, 2),
            other_income=round(other_income, 2),
            total_revenue=round(total_revenue, 2),
            cogs=round(cogs, 2),
            stock_purchases=round(stock_purchases, 2),
            inventory_purchases=round(inventory_purchases, 2),
            gross_profit=round(gross_profit, 2),
            gross_margin_percent=round(gross_margin, 1),
            operating_expenses=round(operating_expenses, 2),
            total_expenses=round(total_expenses, 2),
            net_profit=round(net_profit, 2),
            net_margin_percent=round(net_margin, 1),
            cash_sales=round(cash_sales, 2),
            card_sales=round(card_sales, 2),
            cash_other_income=round(cash_other_income, 2),
            cash_expenses=round(cash_expenses, 2),
            net_cash_flow=round(net_cash_flow, 2),
            outstanding_payables=round(outstanding_payables, 2),
            pending_cheques=round(pending_cheques, 2),
            overdue_payables=round(overdue_payables, 2),
            due_soon_payables=round(due_soon_payables, 2),
            bounced_cheques=round(bounced_cheques, 2),
            expense_breakdown=expense_breakdown,
            income_breakdown=income_breakdown,
            daily_series=daily_series,
        )

    def sync_pos_daily_sales(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        sale_date: date,
        payment_method: str,
        user_id: Optional[int] = None,
    ) -> None:
        """Upsert a single daily POS sales summary FinanceEntry per branch, date, and payment method."""
        method = (payment_method or "CASH").upper()
        start_dt = datetime.combine(sale_date, time.min).replace(tzinfo=timezone.utc)
        end_dt = datetime.combine(sale_date, time.max).replace(tzinfo=timezone.utc)

        orders = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == branch_id,
                PosOrder.status == "PAID",
                PosOrder.is_deleted == False,
                PosOrder.payment_method == method,
                or_(
                    PosOrder.business_date == sale_date,
                    (PosOrder.business_date.is_(None))
                    & (PosOrder.paid_at >= start_dt)
                    & (PosOrder.paid_at <= end_dt),
                ),
            )
            .all()
        )

        total = sum((Decimal(str(o.total_amount or 0)) for o in orders), Decimal("0.00"))
        count = len(orders)

        existing = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.branch_id == branch_id,
                FinanceEntry.entry_date == sale_date,
                FinanceEntry.source_type == "POS_DAILY_SALES",
                FinanceEntry.payment_method == method,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )

        if total > Decimal("0.00"):
            label = "Cash" if method == "CASH" else "Card" if method == "CARD" else method.title()
            title = f"POS Daily Sales ({label}) — {sale_date.isoformat()}"
            notes = f"Auto-synced from {count} paid POS order(s)"
            now_utc = datetime.now(timezone.utc)

            if existing:
                existing.amount = total
                existing.amount_paid = total
                existing.title = title
                existing.notes = notes
                existing.payment_status = "PAID"
                existing.settled_method = method
                existing.paid_at = now_utc
            else:
                cat = self.get_or_create_category(db, restaurant_id, "POS Sales", "INCOME")
                db.add(
                    FinanceEntry(
                        restaurant_id=restaurant_id,
                        branch_id=branch_id,
                        category_id=cat.id,
                        entry_type="INCOME",
                        title=title,
                        amount=total,
                        amount_paid=total,
                        payment_method=method,
                        payment_status="PAID",
                        settled_method=method,
                        paid_at=now_utc,
                        entry_date=sale_date,
                        source_type="POS_DAILY_SALES",
                        source_id=branch_id,
                        notes=notes,
                        created_by_id=user_id,
                    )
                )
        elif existing:
            existing.is_deleted = True
