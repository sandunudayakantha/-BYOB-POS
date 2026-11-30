from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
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
    ProfitReportResponse,
)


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

    def create_category(
        self, db: Session, user: User, payload: FinanceCategoryCreate
    ) -> FinanceCategory:
        restaurant_id = self._resolve_restaurant_id(db, user)
        name = payload.name.strip()
        existing = (
            db.query(FinanceCategory)
            .filter(
                FinanceCategory.restaurant_id == restaurant_id,
                FinanceCategory.entry_type == payload.entry_type,
                FinanceCategory.name.ilike(name),
                FinanceCategory.is_deleted == False,
            )
            .first()
        )
        if existing:
            return existing

        cat = FinanceCategory(
            restaurant_id=restaurant_id,
            name=name,
            entry_type=payload.entry_type,
            is_active=True,
        )
        db.add(cat)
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

    # ----------------- Entries -----------------
    def _to_entry_response(self, entry: FinanceEntry) -> FinanceEntryResponse:
        return FinanceEntryResponse(
            id=entry.id,
            restaurant_id=entry.restaurant_id,
            branch_id=entry.branch_id,
            branch_name=entry.branch.name if entry.branch else "All / Head Office",
            category_id=entry.category_id,
            category_name=entry.category.name if entry.category else "Uncategorized",
            entry_type=entry.entry_type,
            title=entry.title,
            amount=float(entry.amount),
            payment_method=entry.payment_method,
            entry_date=entry.entry_date,
            reference_no=entry.reference_no or "",
            notes=entry.notes or "",
            created_by_name=entry.created_by.name if entry.created_by else None,
            created_at=entry.created_at,
        )

    def list_entries(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        entry_type: Optional[str] = None,
        category_id: Optional[int] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
    ) -> list[FinanceEntryResponse]:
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
        if date_from:
            q = q.filter(FinanceEntry.entry_date >= date_from)
        if date_to:
            q = q.filter(FinanceEntry.entry_date <= date_to)

        entries = q.order_by(FinanceEntry.entry_date.desc(), FinanceEntry.id.desc()).all()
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

        entry = FinanceEntry(
            restaurant_id=restaurant_id,
            branch_id=resolved_branch_id,
            category_id=cat.id,
            entry_type=payload.entry_type,
            title=payload.title.strip(),
            amount=Decimal(str(round(payload.amount, 2))),
            payment_method=payload.payment_method,
            entry_date=payload.entry_date,
            reference_no=payload.reference_no.strip(),
            notes=payload.notes.strip(),
            created_by_id=user.id,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        # Re-query with relationships for response formatting
        loaded = (
            db.query(FinanceEntry)
            .options(
                joinedload(FinanceEntry.category),
                joinedload(FinanceEntry.branch),
                joinedload(FinanceEntry.created_by),
            )
            .filter(FinanceEntry.id == entry.id)
            .first()
        )
        return self._to_entry_response(loaded)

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
        if "entry_date" in data and data["entry_date"] is not None:
            entry.entry_date = data["entry_date"]
        if "reference_no" in data and data["reference_no"] is not None:
            entry.reference_no = data["reference_no"].strip()
        if "notes" in data and data["notes"] is not None:
            entry.notes = data["notes"].strip()

        db.commit()
        loaded = (
            db.query(FinanceEntry)
            .options(
                joinedload(FinanceEntry.category),
                joinedload(FinanceEntry.branch),
                joinedload(FinanceEntry.created_by),
            )
            .filter(FinanceEntry.id == entry.id)
            .first()
        )
        return self._to_entry_response(loaded)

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

        # Resolve target branches for this restaurant
        branch_q = db.query(Branch.id).filter(
            Branch.restaurant_id == restaurant_id,
            Branch.is_deleted == False,
        )
        if resolved_branch_id is not None:
            branch_q = branch_q.filter(Branch.id == resolved_branch_id)
        branch_ids = [b[0] for b in branch_q.all()]

        # 1. POS Paid Orders
        pos_orders = []
        if branch_ids:
            pos_orders = (
                db.query(PosOrder)
                .options(joinedload(PosOrder.items))
                .filter(
                    PosOrder.branch_id.in_(branch_ids),
                    PosOrder.status == "PAID",
                    PosOrder.is_deleted == False,
                    PosOrder.paid_at >= start_dt,
                    PosOrder.paid_at <= end_dt,
                )
                .all()
            )

        pos_gross_sales = 0.0
        pos_discounts = 0.0
        pos_net_sales = 0.0
        food_sales = 0.0
        beverage_sales = 0.0
        cash_sales = 0.0
        card_sales = 0.0
        daily_pos: dict[str, float] = defaultdict(float)

        for o in pos_orders:
            sub = float(o.subtotal or 0)
            disc = float(o.discount_amount or 0)
            tot = float(o.total_amount or 0)
            pos_gross_sales += sub
            pos_discounts += disc
            pos_net_sales += tot
            if (o.payment_method or "").upper() == "CASH":
                cash_sales += tot
            elif (o.payment_method or "").upper() == "CARD":
                card_sales += tot

            order_day = (o.paid_at or o.created_at).date().isoformat()
            daily_pos[order_day] += tot

            for item in o.items:
                line = float(item.unit_price or 0) * float(item.quantity or 0)
                if (item.product_type or "").upper() == "BEVERAGE":
                    beverage_sales += line
                else:
                    food_sales += line

        # 2. Inventory COGS (SALE_DEDUCTION) & Stock Purchases (PURCHASE_IN)
        cogs = 0.0
        stock_purchases = 0.0
        daily_cogs: dict[str, float] = defaultdict(float)

        if branch_ids:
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
                cost = abs(float(tx.quantity_delta or 0)) * float(tx.unit_cost_at_time or 0)
                if tx.transaction_type == InventoryTransactionType.SALE_DEDUCTION.value:
                    cogs += cost
                    daily_cogs[tx.created_at.date().isoformat()] += cost
                elif tx.transaction_type == InventoryTransactionType.PURCHASE_IN.value:
                    stock_purchases += cost

        # 3. Manual Finance Entries (Other Income & Operating Expenses)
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
        cash_other_income = 0.0
        cash_expenses = 0.0
        daily_income: dict[str, float] = defaultdict(float)
        daily_expense: dict[str, float] = defaultdict(float)
        cat_totals: dict[tuple[int, str, str], list] = {}

        for e in entries:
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
                if e.payment_method == "CASH":
                    cash_other_income += amt
            else:
                operating_expenses += amt
                daily_expense[day_str] += amt
                if e.payment_method == "CASH":
                    cash_expenses += amt

        total_revenue = pos_net_sales + other_income
        gross_profit = total_revenue - cogs
        net_profit = gross_profit - operating_expenses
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

        # Build continuous daily series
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
                    net_profit=round(d_rev - d_cogs - d_exp, 2),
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
            pos_net_sales=round(pos_net_sales, 2),
            food_sales=round(food_sales, 2),
            beverage_sales=round(beverage_sales, 2),
            other_income=round(other_income, 2),
            total_revenue=round(total_revenue, 2),
            cogs=round(cogs, 2),
            stock_purchases=round(stock_purchases, 2),
            gross_profit=round(gross_profit, 2),
            gross_margin_percent=round(gross_margin, 1),
            operating_expenses=round(operating_expenses, 2),
            net_profit=round(net_profit, 2),
            net_margin_percent=round(net_margin, 1),
            cash_sales=round(cash_sales, 2),
            card_sales=round(card_sales, 2),
            cash_other_income=round(cash_other_income, 2),
            cash_expenses=round(cash_expenses, 2),
            net_cash_flow=round(net_cash_flow, 2),
            expense_breakdown=expense_breakdown,
            income_breakdown=income_breakdown,
            daily_series=daily_series,
        )
