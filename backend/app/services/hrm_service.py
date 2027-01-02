from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AuthorizationException, BadRequestException, ConflictException, NotFoundException
from app.models.enums import UserRole
from app.models.hrm import (
    HrmHolidayType,
    HrmRoleLeaveQuota,
    HrmRolePolicy,
    HrmRosterEntry,
    HrmShift,
)
from app.models.rbac import Role
from app.models.user import User
from app.schemas.hrm import (
    HrmBulkRosterAssign,
    HrmCopyWeekRequest,
    HrmHolidayTypeCreate,
    HrmHolidayTypeUpdate,
    HrmRoleLeaveQuotaResponse,
    HrmRolePolicyResponse,
    HrmRolePolicyUpsert,
    HrmRosterEntryResponse,
    HrmRosterUpsert,
    HrmShiftCreate,
    HrmShiftResponse,
    HrmShiftUpdate,
    UserLeaveBalanceItem,
)

DEFAULT_HOLIDAY_TYPES = [
    {"name": "Weekly Off", "is_paid": True, "allow_half_day": True, "counts_toward_quota": True, "color": "#F59E0B"},
    {"name": "Casual Leave", "is_paid": True, "allow_half_day": True, "counts_toward_quota": True, "color": "#3B82F6"},
    {"name": "Sick Leave", "is_paid": True, "allow_half_day": True, "counts_toward_quota": True, "color": "#EF4444"},
    {"name": "Public Holiday", "is_paid": True, "allow_half_day": False, "counts_toward_quota": False, "color": "#10B981"},
    {"name": "Unpaid Leave", "is_paid": False, "allow_half_day": True, "counts_toward_quota": False, "color": "#64748B"},
]


class HrmService:
    def _resolve_restaurant_id(self, user: User) -> int:
        if user.restaurant_id:
            return user.restaurant_id
        raise AuthorizationException("Restaurant context is required for HRM operations")

    @staticmethod
    def _extract_segments(s: HrmShift) -> list[dict]:
        raw = getattr(s, "time_segments", None) or []
        if isinstance(raw, list) and len(raw) > 0:
            cleaned: list[dict] = []
            for seg in raw:
                st = str(seg.get("start_time", ""))[:5]
                et = str(seg.get("end_time", ""))[:5]
                if st and et:
                    cleaned.append({"start_time": st, "end_time": et})
            if cleaned:
                return cleaned
        return [{"start_time": s.start_time.strftime("%H:%M"), "end_time": s.end_time.strftime("%H:%M")}]

    @staticmethod
    def _segment_minutes(st: str, et: str) -> tuple[int, bool]:
        sh, sm = map(int, st.split(":")[:2])
        eh, em = map(int, et.split(":")[:2])
        start_m = sh * 60 + sm
        end_m = eh * 60 + em
        ends_next_day = end_m <= start_m
        if ends_next_day:
            end_m += 24 * 60
        return end_m - start_m, ends_next_day

    @classmethod
    def _format_shift_segments(cls, s: HrmShift) -> tuple[list[dict], str, int]:
        raw_segs = cls._extract_segments(s)
        formatted: list[dict] = []
        parts: list[str] = []
        gross_minutes = 0
        for seg in raw_segs:
            mins, next_day = cls._segment_minutes(seg["start_time"], seg["end_time"])
            gross_minutes += mins
            formatted.append({
                "start_time": seg["start_time"],
                "end_time": seg["end_time"],
                "ends_next_day": next_day,
            })
            parts.append(f"{seg['start_time']}–{seg['end_time']}{' (+1d)' if next_day else ''}")
        net_minutes = max(0, gross_minutes - int(s.break_minutes or 0))
        return formatted, " & ".join(parts), net_minutes

    @classmethod
    def _to_shift_response(cls, s: HrmShift) -> HrmShiftResponse:
        segs, display_time, total_minutes = cls._format_shift_segments(s)
        return HrmShiftResponse(
            id=s.id,
            restaurant_id=s.restaurant_id,
            branch_id=s.branch_id,
            name=s.name,
            start_time=s.start_time.strftime("%H:%M"),
            end_time=s.end_time.strftime("%H:%M"),
            time_segments=segs,
            display_time=display_time,
            total_minutes=total_minutes,
            break_minutes=s.break_minutes,
            color=s.color,
            is_active=s.is_active,
        )

    @classmethod
    def _to_roster_response(cls, e: HrmRosterEntry) -> HrmRosterEntryResponse:
        shift_time = cls._format_shift_segments(e.shift)[1] if e.shift else None
        return HrmRosterEntryResponse(
            id=e.id,
            user_id=e.user_id,
            user_name=e.user.name if e.user else "",
            roster_date=e.roster_date,
            branch_id=e.branch_id,
            entry_kind=e.entry_kind,
            shift_id=e.shift_id,
            shift_name=e.shift.name if e.shift else None,
            shift_time=shift_time,
            shift_color=e.shift.color if e.shift else None,
            holiday_type_id=e.holiday_type_id,
            holiday_type_name=e.holiday_type.name if e.holiday_type else None,
            holiday_color=e.holiday_type.color if e.holiday_type else None,
            is_paid=e.holiday_type.is_paid if e.holiday_type else None,
            day_portion=e.day_portion,
            notes=e.notes,
        )

    # ----------------- Shifts -----------------
    def list_shifts(self, db: Session, user: User) -> list[HrmShiftResponse]:
        rest_id = self._resolve_restaurant_id(user)
        rows = (
            db.query(HrmShift)
            .filter(HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
            .order_by(HrmShift.start_time.asc(), HrmShift.name.asc())
            .all()
        )
        return [self._to_shift_response(r) for r in rows]

    def create_shift(self, db: Session, user: User, payload: HrmShiftCreate) -> HrmShiftResponse:
        rest_id = self._resolve_restaurant_id(user)
        if payload.time_segments:
            seg_dicts = [
                {
                    "start_time": seg.start_time.strftime("%H:%M"),
                    "end_time": seg.end_time.strftime("%H:%M"),
                }
                for seg in payload.time_segments
            ]
            first_start = payload.time_segments[0].start_time
            last_end = payload.time_segments[-1].end_time
        else:
            seg_dicts = [
                {
                    "start_time": payload.start_time.strftime("%H:%M"),
                    "end_time": payload.end_time.strftime("%H:%M"),
                }
            ]
            first_start = payload.start_time
            last_end = payload.end_time

        s = HrmShift(
            restaurant_id=rest_id,
            branch_id=payload.branch_id,
            name=payload.name.strip(),
            start_time=first_start,
            end_time=last_end,
            time_segments=seg_dicts,
            break_minutes=payload.break_minutes,
            color=payload.color,
            is_active=payload.is_active,
        )
        db.add(s)
        db.commit()
        db.refresh(s)
        return self._to_shift_response(s)

    def update_shift(self, db: Session, user: User, shift_id: int, payload: HrmShiftUpdate) -> HrmShiftResponse:
        rest_id = self._resolve_restaurant_id(user)
        s = (
            db.query(HrmShift)
            .filter(HrmShift.id == shift_id, HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
            .first()
        )
        if not s:
            raise NotFoundException("Shift not found")
        if payload.time_segments is not None and len(payload.time_segments) > 0:
            s.time_segments = [
                {
                    "start_time": seg.start_time.strftime("%H:%M"),
                    "end_time": seg.end_time.strftime("%H:%M"),
                }
                for seg in payload.time_segments
            ]
            s.start_time = payload.time_segments[0].start_time
            s.end_time = payload.time_segments[-1].end_time
        for field in ("branch_id", "name", "break_minutes", "color", "is_active"):
            val = getattr(payload, field)
            if val is not None:
                setattr(s, field, val.strip() if isinstance(val, str) else val)
        if payload.time_segments is None:
            if payload.start_time is not None:
                s.start_time = payload.start_time
            if payload.end_time is not None:
                s.end_time = payload.end_time
            if payload.start_time is not None or payload.end_time is not None:
                s.time_segments = [
                    {
                        "start_time": s.start_time.strftime("%H:%M"),
                        "end_time": s.end_time.strftime("%H:%M"),
                    }
                ]
        db.commit()
        db.refresh(s)
        return self._to_shift_response(s)

    def delete_shift(self, db: Session, user: User, shift_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        s = (
            db.query(HrmShift)
            .filter(HrmShift.id == shift_id, HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
            .first()
        )
        if not s:
            raise NotFoundException("Shift not found")
        s.is_deleted = True
        s.is_active = False
        db.commit()

    # ----------------- Holiday Types -----------------
    def _ensure_default_holidays(self, db: Session, rest_id: int) -> None:
        has_any = (
            db.query(HrmHolidayType.id)
            .filter(HrmHolidayType.restaurant_id == rest_id)
            .first()
        )
        if not has_any:
            for item in DEFAULT_HOLIDAY_TYPES:
                db.add(HrmHolidayType(restaurant_id=rest_id, **item))
            db.commit()

    def list_holiday_types(self, db: Session, user: User) -> list[HrmHolidayType]:
        rest_id = self._resolve_restaurant_id(user)
        self._ensure_default_holidays(db, rest_id)
        return (
            db.query(HrmHolidayType)
            .filter(HrmHolidayType.restaurant_id == rest_id, HrmHolidayType.is_deleted == False)
            .order_by(HrmHolidayType.name.asc())
            .all()
        )

    def create_holiday_type(self, db: Session, user: User, payload: HrmHolidayTypeCreate) -> HrmHolidayType:
        rest_id = self._resolve_restaurant_id(user)
        self._ensure_default_holidays(db, rest_id)
        dup = (
            db.query(HrmHolidayType)
            .filter(
                HrmHolidayType.restaurant_id == rest_id,
                func.lower(HrmHolidayType.name) == payload.name.strip().lower(),
                HrmHolidayType.is_deleted == False,
            )
            .first()
        )
        if dup:
            raise ConflictException(f"Holiday type '{payload.name}' already exists")
        ht = HrmHolidayType(
            restaurant_id=rest_id,
            name=payload.name.strip(),
            is_paid=payload.is_paid,
            allow_half_day=payload.allow_half_day,
            counts_toward_quota=payload.counts_toward_quota,
            color=payload.color,
            is_active=payload.is_active,
        )
        db.add(ht)
        db.commit()
        db.refresh(ht)
        return ht

    def update_holiday_type(self, db: Session, user: User, holiday_id: int, payload: HrmHolidayTypeUpdate) -> HrmHolidayType:
        rest_id = self._resolve_restaurant_id(user)
        ht = (
            db.query(HrmHolidayType)
            .filter(HrmHolidayType.id == holiday_id, HrmHolidayType.restaurant_id == rest_id, HrmHolidayType.is_deleted == False)
            .first()
        )
        if not ht:
            raise NotFoundException("Holiday type not found")
        for field in ("name", "is_paid", "allow_half_day", "counts_toward_quota", "color", "is_active"):
            val = getattr(payload, field)
            if val is not None:
                setattr(ht, field, val.strip() if isinstance(val, str) else val)
        db.commit()
        db.refresh(ht)
        return ht

    def delete_holiday_type(self, db: Session, user: User, holiday_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        ht = (
            db.query(HrmHolidayType)
            .filter(HrmHolidayType.id == holiday_id, HrmHolidayType.restaurant_id == rest_id, HrmHolidayType.is_deleted == False)
            .first()
        )
        if not ht:
            raise NotFoundException("Holiday type not found")
        ht.is_deleted = True
        ht.is_active = False
        db.commit()

    # ----------------- Role Policies (Off-Days, Leave Quotas & HRM Rules) -----------------
    def _build_role_leave_quotas(
        self,
        holiday_types: list[HrmHolidayType],
        quota_map: dict[int, HrmRoleLeaveQuota],
    ) -> list[HrmRoleLeaveQuotaResponse]:
        items: list[HrmRoleLeaveQuotaResponse] = []
        for ht in holiday_types:
            q = quota_map.get(ht.id)
            items.append(
                HrmRoleLeaveQuotaResponse(
                    holiday_type_id=ht.id,
                    holiday_type_name=ht.name,
                    is_paid=ht.is_paid,
                    color=ht.color,
                    monthly_allowance=float(q.monthly_allowance) if q else 0.0,
                    annual_allowance=float(q.annual_allowance) if q else 0.0,
                    max_consecutive_days=q.max_consecutive_days if q else None,
                    notes=q.notes if q else "",
                )
            )
        return items

    def list_role_policies(self, db: Session, user: User) -> list[HrmRolePolicyResponse]:
        rest_id = self._resolve_restaurant_id(user)
        roles = (
            db.query(Role)
            .filter(
                Role.is_deleted == False,
                Role.name != UserRole.SUPER_ADMIN.value,
                (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
            )
            .all()
        )
        by_name: dict[str, Role] = {}
        for r in roles:
            k = r.name.lower()
            if k not in by_name or r.restaurant_id is not None:
                by_name[k] = r

        policies = (
            db.query(HrmRolePolicy)
            .options(joinedload(HrmRolePolicy.default_shift))
            .filter(HrmRolePolicy.restaurant_id == rest_id, HrmRolePolicy.is_deleted == False)
            .all()
        )
        pol_map = {p.role_id: p for p in policies}

        holiday_types = self.list_holiday_types(db, user)
        all_quotas = (
            db.query(HrmRoleLeaveQuota)
            .filter(
                HrmRoleLeaveQuota.restaurant_id == rest_id,
                HrmRoleLeaveQuota.is_deleted == False,
            )
            .all()
        )
        quotas_by_role: dict[int, dict[int, HrmRoleLeaveQuota]] = {}
        for q in all_quotas:
            quotas_by_role.setdefault(q.role_id, {})[q.holiday_type_id] = q

        result: list[HrmRolePolicyResponse] = []
        for r in sorted(by_name.values(), key=lambda x: x.name):
            p = pol_map.get(r.id)
            result.append(
                HrmRolePolicyResponse(
                    id=p.id if p else None,
                    role_id=r.id,
                    role_name=r.name,
                    monthly_off_days=float(p.monthly_off_days) if p else 4.0,
                    annual_leave_days=float(p.annual_leave_days) if p else 14.0,
                    default_shift_id=p.default_shift_id if p else None,
                    default_shift_name=p.default_shift.name if (p and p.default_shift) else None,
                    grace_minutes=int(p.grace_minutes) if (p and p.grace_minutes is not None) else 10,
                    max_weekly_hours=float(p.max_weekly_hours) if (p and p.max_weekly_hours is not None) else 48.0,
                    overtime_eligible=bool(p.overtime_eligible) if (p and p.overtime_eligible is not None) else True,
                    leave_quotas=self._build_role_leave_quotas(
                        holiday_types, quotas_by_role.get(r.id, {})
                    ),
                )
            )
        return result

    def upsert_role_policy(self, db: Session, user: User, payload: HrmRolePolicyUpsert) -> HrmRolePolicyResponse:
        rest_id = self._resolve_restaurant_id(user)
        role = (
            db.query(Role)
            .filter(
                Role.id == payload.role_id,
                Role.is_deleted == False,
                (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
            )
            .first()
        )
        if not role:
            raise NotFoundException("Role not found")

        if payload.default_shift_id is not None:
            shift = (
                db.query(HrmShift)
                .filter(HrmShift.id == payload.default_shift_id, HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
                .first()
            )
            if not shift:
                raise NotFoundException("Default shift not found")

        pol = (
            db.query(HrmRolePolicy)
            .filter(
                HrmRolePolicy.restaurant_id == rest_id,
                HrmRolePolicy.role_id == role.id,
                HrmRolePolicy.is_deleted == False,
            )
            .first()
        )
        if not pol:
            pol = HrmRolePolicy(restaurant_id=rest_id, role_id=role.id)
            db.add(pol)

        pol.monthly_off_days = Decimal(str(payload.monthly_off_days))
        pol.annual_leave_days = Decimal(str(payload.annual_leave_days))
        pol.default_shift_id = payload.default_shift_id
        pol.grace_minutes = int(payload.grace_minutes)
        pol.max_weekly_hours = Decimal(str(payload.max_weekly_hours))
        pol.overtime_eligible = bool(payload.overtime_eligible)

        if payload.leave_quotas is not None:
            existing_rows = (
                db.query(HrmRoleLeaveQuota)
                .filter(
                    HrmRoleLeaveQuota.restaurant_id == rest_id,
                    HrmRoleLeaveQuota.role_id == role.id,
                    HrmRoleLeaveQuota.is_deleted == False,
                )
                .all()
            )
            existing_map = {q.holiday_type_id: q for q in existing_rows}
            valid_ht_ids = {
                ht.id for ht in self.list_holiday_types(db, user)
            }
            for item in payload.leave_quotas:
                if item.holiday_type_id not in valid_ht_ids:
                    continue
                row = existing_map.get(item.holiday_type_id)
                if not row:
                    row = HrmRoleLeaveQuota(
                        restaurant_id=rest_id,
                        role_id=role.id,
                        holiday_type_id=item.holiday_type_id,
                    )
                    db.add(row)
                row.monthly_allowance = Decimal(str(item.monthly_allowance))
                row.annual_allowance = Decimal(str(item.annual_allowance))
                row.max_consecutive_days = item.max_consecutive_days
                row.notes = (item.notes or "").strip()

        db.commit()

        reloaded = (
            db.query(HrmRolePolicy)
            .options(joinedload(HrmRolePolicy.default_shift))
            .filter(HrmRolePolicy.id == pol.id)
            .first()
        )
        holiday_types = self.list_holiday_types(db, user)
        updated_quotas = (
            db.query(HrmRoleLeaveQuota)
            .filter(
                HrmRoleLeaveQuota.restaurant_id == rest_id,
                HrmRoleLeaveQuota.role_id == role.id,
                HrmRoleLeaveQuota.is_deleted == False,
            )
            .all()
        )
        return HrmRolePolicyResponse(
            id=reloaded.id,
            role_id=role.id,
            role_name=role.name,
            monthly_off_days=float(reloaded.monthly_off_days),
            annual_leave_days=float(reloaded.annual_leave_days),
            default_shift_id=reloaded.default_shift_id,
            default_shift_name=reloaded.default_shift.name if reloaded.default_shift else None,
            grace_minutes=int(reloaded.grace_minutes or 0),
            max_weekly_hours=float(reloaded.max_weekly_hours or 0),
            overtime_eligible=bool(reloaded.overtime_eligible),
            leave_quotas=self._build_role_leave_quotas(
                holiday_types, {q.holiday_type_id: q for q in updated_quotas}
            ),
        )

    # ----------------- Roster Management -----------------
    def _validate_and_prepare_entry(
        self,
        db: Session,
        rest_id: int,
        entry_kind: str,
        shift_id: Optional[int],
        holiday_type_id: Optional[int],
        day_portion: str,
    ) -> tuple[Optional[int], Optional[int], str]:
        if entry_kind == "SHIFT":
            if not shift_id:
                raise BadRequestException("shift_id is required when entry_kind is SHIFT")
            shift = (
                db.query(HrmShift)
                .filter(HrmShift.id == shift_id, HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
                .first()
            )
            if not shift:
                raise NotFoundException("Shift not found")
            return shift.id, None, "FULL_DAY"

        # entry_kind == "OFF"
        if not holiday_type_id:
            raise BadRequestException("holiday_type_id is required when entry_kind is OFF")
        ht = (
            db.query(HrmHolidayType)
            .filter(HrmHolidayType.id == holiday_type_id, HrmHolidayType.restaurant_id == rest_id, HrmHolidayType.is_deleted == False)
            .first()
        )
        if not ht:
            raise NotFoundException("Holiday type not found")
        if day_portion != "FULL_DAY" and not ht.allow_half_day:
            raise BadRequestException(f"{ht.name} does not allow half-day leave")
        if day_portion != "FULL_DAY" and shift_id:
            # Optional shift for the working half of a half-day leave
            shift = (
                db.query(HrmShift)
                .filter(HrmShift.id == shift_id, HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
                .first()
            )
            if not shift:
                raise NotFoundException("Shift not found")
            return shift.id, ht.id, day_portion
        return None, ht.id, day_portion

    def list_roster(
        self,
        db: Session,
        user: User,
        start_date: date,
        end_date: date,
        user_id: Optional[int] = None,
    ) -> list[HrmRosterEntryResponse]:
        rest_id = self._resolve_restaurant_id(user)
        q = (
            db.query(HrmRosterEntry)
            .options(
                joinedload(HrmRosterEntry.user),
                joinedload(HrmRosterEntry.shift),
                joinedload(HrmRosterEntry.holiday_type),
            )
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.is_deleted == False,
                HrmRosterEntry.roster_date >= start_date,
                HrmRosterEntry.roster_date <= end_date,
            )
        )
        if user_id is not None:
            q = q.filter(HrmRosterEntry.user_id == user_id)
        rows = q.order_by(HrmRosterEntry.roster_date.asc(), HrmRosterEntry.user_id.asc()).all()
        return [self._to_roster_response(r) for r in rows]

    def upsert_roster_entry(self, db: Session, user: User, payload: HrmRosterUpsert) -> HrmRosterEntryResponse:
        rest_id = self._resolve_restaurant_id(user)
        target_user = (
            db.query(User)
            .filter(User.id == payload.user_id, User.restaurant_id == rest_id, User.is_deleted == False)
            .first()
        )
        if not target_user:
            raise NotFoundException("Staff user not found")

        s_id, h_id, portion = self._validate_and_prepare_entry(
            db, rest_id, payload.entry_kind, payload.shift_id, payload.holiday_type_id, payload.day_portion
        )

        entry = (
            db.query(HrmRosterEntry)
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.user_id == payload.user_id,
                HrmRosterEntry.roster_date == payload.roster_date,
                HrmRosterEntry.is_deleted == False,
            )
            .first()
        )
        if not entry:
            entry = HrmRosterEntry(
                restaurant_id=rest_id,
                user_id=payload.user_id,
                roster_date=payload.roster_date,
                created_by_id=user.id,
            )
            db.add(entry)

        entry.branch_id = payload.branch_id
        entry.entry_kind = payload.entry_kind
        entry.shift_id = s_id
        entry.holiday_type_id = h_id
        entry.day_portion = portion
        entry.notes = payload.notes.strip()
        db.commit()

        reloaded = (
            db.query(HrmRosterEntry)
            .options(joinedload(HrmRosterEntry.user), joinedload(HrmRosterEntry.shift), joinedload(HrmRosterEntry.holiday_type))
            .filter(HrmRosterEntry.id == entry.id)
            .first()
        )
        return self._to_roster_response(reloaded)

    def bulk_assign_roster(self, db: Session, user: User, payload: HrmBulkRosterAssign) -> dict:
        rest_id = self._resolve_restaurant_id(user)
        s_id, h_id, portion = self._validate_and_prepare_entry(
            db, rest_id, payload.entry_kind, payload.shift_id, payload.holiday_type_id, payload.day_portion
        )

        valid_users = (
            db.query(User.id)
            .filter(User.id.in_(payload.user_ids), User.restaurant_id == rest_id, User.is_deleted == False)
            .all()
        )
        valid_user_ids = [u[0] for u in valid_users]
        if not valid_user_ids:
            raise NotFoundException("No valid users found")

        existing = (
            db.query(HrmRosterEntry)
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.user_id.in_(valid_user_ids),
                HrmRosterEntry.roster_date.in_(payload.dates),
                HrmRosterEntry.is_deleted == False,
            )
            .all()
        )
        existing_map = {(e.user_id, e.roster_date): e for e in existing}

        count = 0
        for uid in valid_user_ids:
            for dt in payload.dates:
                entry = existing_map.get((uid, dt))
                if not entry:
                    entry = HrmRosterEntry(
                        restaurant_id=rest_id,
                        user_id=uid,
                        roster_date=dt,
                        created_by_id=user.id,
                    )
                    db.add(entry)
                entry.branch_id = payload.branch_id
                entry.entry_kind = payload.entry_kind
                entry.shift_id = s_id
                entry.holiday_type_id = h_id
                entry.day_portion = portion
                entry.notes = payload.notes.strip()
                count += 1

        db.commit()
        return {"updated_count": count}

    def copy_week_roster(self, db: Session, user: User, payload: HrmCopyWeekRequest) -> dict:
        rest_id = self._resolve_restaurant_id(user)
        src_end = payload.source_week_start + timedelta(days=6)
        q = db.query(HrmRosterEntry).filter(
            HrmRosterEntry.restaurant_id == rest_id,
            HrmRosterEntry.is_deleted == False,
            HrmRosterEntry.roster_date >= payload.source_week_start,
            HrmRosterEntry.roster_date <= src_end,
        )
        if payload.user_ids:
            q = q.filter(HrmRosterEntry.user_id.in_(payload.user_ids))
        src_entries = q.all()

        delta = payload.target_week_start - payload.source_week_start
        tgt_end = payload.target_week_start + timedelta(days=6)
        existing_tgt = (
            db.query(HrmRosterEntry)
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.is_deleted == False,
                HrmRosterEntry.roster_date >= payload.target_week_start,
                HrmRosterEntry.roster_date <= tgt_end,
            )
            .all()
        )
        tgt_map = {(e.user_id, e.roster_date): e for e in existing_tgt}

        copied = 0
        for src in src_entries:
            new_date = src.roster_date + delta
            tgt = tgt_map.get((src.user_id, new_date))
            if not tgt:
                tgt = HrmRosterEntry(
                    restaurant_id=rest_id,
                    user_id=src.user_id,
                    roster_date=new_date,
                    created_by_id=user.id,
                )
                db.add(tgt)
            tgt.branch_id = src.branch_id
            tgt.entry_kind = src.entry_kind
            tgt.shift_id = src.shift_id
            tgt.holiday_type_id = src.holiday_type_id
            tgt.day_portion = src.day_portion
            tgt.notes = src.notes
            copied += 1

        db.commit()
        return {"copied_count": copied}

    def delete_roster_entry(self, db: Session, user: User, entry_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        entry = (
            db.query(HrmRosterEntry)
            .filter(HrmRosterEntry.id == entry_id, HrmRosterEntry.restaurant_id == rest_id, HrmRosterEntry.is_deleted == False)
            .first()
        )
        if not entry:
            raise NotFoundException("Roster entry not found")
        entry.is_deleted = True
        db.commit()

    def get_leave_balances(self, db: Session, user: User, month_date: Optional[date] = None) -> list[UserLeaveBalanceItem]:
        rest_id = self._resolve_restaurant_id(user)
        ref = month_date or date.today()
        month_start = ref.replace(day=1)
        if ref.month == 12:
            month_end = date(ref.year + 1, 1, 1) - timedelta(days=1)
        else:
            month_end = date(ref.year, ref.month + 1, 1) - timedelta(days=1)

        users = (
            db.query(User)
            .options(joinedload(User.role_rel))
            .filter(User.restaurant_id == rest_id, User.is_deleted == False)
            .order_by(User.name.asc())
            .all()
        )
        policies = self.list_role_policies(db, user)
        pol_by_id = {p.role_id: p for p in policies}
        pol_by_name = {p.role_name.lower(): p for p in policies}

        off_entries = (
            db.query(HrmRosterEntry)
            .options(joinedload(HrmRosterEntry.holiday_type))
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.is_deleted == False,
                HrmRosterEntry.entry_kind == "OFF",
                HrmRosterEntry.roster_date >= month_start,
                HrmRosterEntry.roster_date <= month_end,
            )
            .all()
        )
        used_by_user: dict[int, float] = {}
        for oe in off_entries:
            if oe.holiday_type and not oe.holiday_type.counts_toward_quota:
                continue
            weight = 1.0 if oe.day_portion == "FULL_DAY" else 0.5
            used_by_user[oe.user_id] = used_by_user.get(oe.user_id, 0.0) + weight

        items: list[UserLeaveBalanceItem] = []
        for u in users:
            r_name = u.role_rel.name if u.role_rel else u.role
            pol = (pol_by_id.get(u.role_id) if u.role_id else None) or pol_by_name.get(r_name.lower())
            allowed = pol.monthly_off_days if pol else 4.0
            used = used_by_user.get(u.id, 0.0)
            items.append(
                UserLeaveBalanceItem(
                    user_id=u.id,
                    user_name=u.name,
                    role_id=u.role_id or (pol.role_id if pol else None),
                    role_name=r_name,
                    monthly_off_allowed=allowed,
                    monthly_off_used=used,
                    monthly_off_remaining=round(allowed - used, 1),
                    default_shift_name=pol.default_shift_name if pol else None,
                )
            )
        return items
