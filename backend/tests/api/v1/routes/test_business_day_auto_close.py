from datetime import date, datetime, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.core.settings import settings
from app.models.branch import Branch
from app.models.pos import PosBusinessDay, PosOrder
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.pos_service import PosService


def _setup_branch(db: Session, suffix: str = "ac"):
    owner = User(
        name=f"AutoClose Owner {suffix}",
        email=f"ac_owner_{suffix}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"AutoClose Bistro {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}",
        address="10 Main St",
        phone="0770009999",
    )
    db.add(branch)
    db.commit()
    return owner, rest, branch


def test_business_day_stays_open_overnight_and_auto_closes_at_6am_colombo(db: Session, monkeypatch):
    monkeypatch.setattr(settings, "APP_TIMEZONE", "Asia/Colombo")
    monkeypatch.setattr(settings, "BUSINESS_DAY_AUTO_CLOSE_ENABLED", True)
    monkeypatch.setattr(settings, "BUSINESS_DAY_AUTO_CLOSE_HOUR", 6)

    colombo = ZoneInfo("Asia/Colombo")
    owner, rest, branch = _setup_branch(db, "col")
    service = PosService()

    dec19 = date(2026, 12, 19)
    day = PosBusinessDay(
        restaurant_id=rest.id,
        branch_id=branch.id,
        business_date=dec19,
        status="OPEN",
        opened_at=datetime(2026, 12, 19, 10, 0, tzinfo=colombo).astimezone(timezone.utc),
        opened_by_id=owner.id,
        opening_cash=Decimal("5000.00"),
        expected_cash=Decimal("5000.00"),
    )
    db.add(day)
    db.flush()

    db.add(
        PosOrder(
            restaurant_id=rest.id,
            branch_id=branch.id,
            business_day_id=day.id,
            business_date=dec19,
            order_number="ORD-AC-1",
            status="PAID",
            subtotal=Decimal("2000.00"),
            discount_value=Decimal("0.00"),
            discount_amount=Decimal("0.00"),
            total_amount=Decimal("2000.00"),
            payment_method="CASH",
        )
    )
    db.commit()

    # 1. Dec 20 01:00 AM Asia/Colombo -> still OPEN
    t_1am = datetime(2026, 12, 20, 1, 0, 0, tzinfo=colombo).astimezone(timezone.utc)
    assert service._get_open_business_day(db, branch.id, now_utc=t_1am) is not None

    # 2. Dec 20 05:59:59 AM Asia/Colombo -> still OPEN
    t_before = datetime(2026, 12, 20, 5, 59, 59, tzinfo=colombo).astimezone(timezone.utc)
    assert service._get_open_business_day(db, branch.id, now_utc=t_before) is not None

    # 3. Dec 20 06:00:00 AM Asia/Colombo -> AUTO-CLOSED
    t_6am = datetime(2026, 12, 20, 6, 0, 0, tzinfo=colombo).astimezone(timezone.utc)
    assert service._get_open_business_day(db, branch.id, now_utc=t_6am) is None

    db.refresh(day)
    assert day.status == "CLOSED"
    assert day.closed_by_id is None
    assert day.expected_cash == Decimal("7000.00")
    assert day.actual_cash is None
    assert day.cash_variance is None
    assert "AUTO-CLOSED at 06:00 Asia/Colombo" in day.closing_notes


def test_auto_close_respects_disabled_flag_and_bulk_sweep(db: Session, monkeypatch):
    monkeypatch.setattr(settings, "APP_TIMEZONE", "Asia/Colombo")
    monkeypatch.setattr(settings, "BUSINESS_DAY_AUTO_CLOSE_HOUR", 6)

    colombo = ZoneInfo("Asia/Colombo")
    owner_a, rest_a, branch_a = _setup_branch(db, "swp_a")
    owner_b, rest_b, branch_b = _setup_branch(db, "swp_b")
    service = PosService()

    expired = PosBusinessDay(
        restaurant_id=rest_a.id,
        branch_id=branch_a.id,
        business_date=date(2026, 12, 18),
        status="OPEN",
        opened_at=datetime(2026, 12, 18, 9, 0, tzinfo=colombo).astimezone(timezone.utc),
        opened_by_id=owner_a.id,
        opening_cash=Decimal("1000.00"),
        expected_cash=Decimal("1000.00"),
    )
    active = PosBusinessDay(
        restaurant_id=rest_b.id,
        branch_id=branch_b.id,
        business_date=date(2026, 12, 19),
        status="OPEN",
        opened_at=datetime(2026, 12, 19, 10, 0, tzinfo=colombo).astimezone(timezone.utc),
        opened_by_id=owner_b.id,
        opening_cash=Decimal("1000.00"),
        expected_cash=Decimal("1000.00"),
    )
    db.add_all([expired, active])
    db.commit()

    check_time = datetime(2026, 12, 20, 2, 0, 0, tzinfo=colombo).astimezone(timezone.utc)

    # Disabled flag leaves expired day open
    monkeypatch.setattr(settings, "BUSINESS_DAY_AUTO_CLOSE_ENABLED", False)
    assert service.auto_close_expired_business_days(db, now_utc=check_time) == 0

    # Enabled sweeps only the expired day (Dec 18), leaving Dec 19 OPEN until Dec 20 06:00 AM
    monkeypatch.setattr(settings, "BUSINESS_DAY_AUTO_CLOSE_ENABLED", True)
    assert service.auto_close_expired_business_days(db, now_utc=check_time) == 1

    db.refresh(expired)
    db.refresh(active)
    assert expired.status == "CLOSED"
    assert active.status == "OPEN"
