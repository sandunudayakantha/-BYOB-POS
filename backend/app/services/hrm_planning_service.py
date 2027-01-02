import calendar
from datetime import date, datetime, timedelta
from typing import Optional

from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import (
    AuthorizationException,
    BadRequestException,
    ConflictException,
    NotFoundException,
)
from app.models.enums import UserRole
from app.models.hrm import (
    HrmHolidayType,
    HrmMonthlyRoster,
    HrmOffSwapRequest,
    HrmRoleLeaveQuota,
    HrmRolePolicy,
    HrmRosterEntry,
    HrmRosterRequest,
    HrmShift,
    HrmStaffingRequirement,
)
from app.models.rbac import Role
from app.models.user import User
from app.schemas.hrm import (
    HrmAutoFillResult,
    HrmConflictItem,
    HrmGapItem,
    HrmHolidayTypeResponse,
    HrmMonthlyRosterResponse,
    HrmMonthlyRosterUpsert,
    HrmMyQuotaItem,
    HrmMyRosterBundle,
    HrmOffSwapCreate,
    HrmOffSwapResponse,
    HrmPeerInfo,
    HrmRosterEntryResponse,
    HrmRosterRequestCreate,
    HrmRosterRequestResponse,
    HrmShiftResponse,
    HrmStaffingRequirementCreate,
    HrmStaffingRequirementResponse,
)


def _month_bounds(month_year: str) -> tuple[date, date]:
    try:
        year_str, month_str = month_year.split("-")
        year, month = int(year_str), int(month_str)
        last_day = calendar.monthrange(year, month)[1]
        return date(year, month, 1), date(year, month, last_day)
    except Exception:
        raise BadRequestException("Invalid month_year format. Use YYYY-MM.")


def _shift_duration_hours(shift: HrmShift) -> float:
    start_dt = datetime.combine(date.today(), shift.start_time)
    end_dt = datetime.combine(date.today(), shift.end_time)
    if end_dt <= start_dt:
        end_dt += timedelta(days=1)
    gross = (end_dt - start_dt).total_seconds() / 3600.0
    return max(0.5, round(gross - (shift.break_minutes or 0) / 60.0, 2))


class HrmPlanningService:
    def _resolve_restaurant_id(self, user: User) -> int:
        if not user.restaurant_id:
            raise AuthorizationException("No restaurant associated with user")
        return user.restaurant_id

    def _get_user_role(self, db: Session, user: User) -> tuple[Optional[int], str]:
        if user.role_id:
            r = db.query(Role).filter(Role.id == user.role_id, Role.is_deleted == False).first()
            if r:
                return r.id, r.name
        r = (
            db.query(Role)
            .filter(
                Role.is_deleted == False,
                (Role.restaurant_id == user.restaurant_id) | (Role.restaurant_id.is_(None)),
                Role.name == user.role,
            )
            .first()
        )
        return (r.id, r.name) if r else (None, user.role)

    def _format_shift(self, s: HrmShift) -> HrmShiftResponse:
        return HrmShiftResponse(
            id=s.id,
            restaurant_id=s.restaurant_id,
            branch_id=s.branch_id,
            name=s.name,
            start_time=s.start_time.strftime("%H:%M"),
            end_time=s.end_time.strftime("%H:%M"),
            break_minutes=s.break_minutes,
            color=s.color,
            is_active=s.is_active,
        )

    def _format_entry(self, e: HrmRosterEntry) -> HrmRosterEntryResponse:
        shift_time = None
        if e.shift:
            shift_time = f"{e.shift.start_time.strftime('%H:%M')}–{e.shift.end_time.strftime('%H:%M')}"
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
            notes=e.notes or "",
        )

    def _format_request(self, r: HrmRosterRequest) -> HrmRosterRequestResponse:
        u = r.user
        role_name = u.role_rel.name if (u and u.role_rel) else (u.role if u else "")
        return HrmRosterRequestResponse(
            id=r.id,
            monthly_roster_id=r.monthly_roster_id,
            user_id=r.user_id,
            user_name=u.name if u else "",
            role_id=u.role_id if u else None,
            role_name=role_name,
            roster_date=r.roster_date,
            request_kind=r.request_kind,
            holiday_type_id=r.holiday_type_id,
            holiday_type_name=r.holiday_type.name if r.holiday_type else None,
            holiday_color=r.holiday_type.color if r.holiday_type else None,
            shift_id=r.shift_id,
            shift_name=r.shift.name if r.shift else None,
            day_portion=r.day_portion,
            status=r.status,
            notes=r.notes or "",
        )

    def _format_monthly(self, db: Session, mr: HrmMonthlyRoster) -> HrmMonthlyRosterResponse:
        req_count = (
            db.query(HrmRosterRequest)
            .filter(HrmRosterRequest.monthly_roster_id == mr.id, HrmRosterRequest.is_deleted == False)
            .count()
        )
        pending_swaps = (
            db.query(HrmOffSwapRequest)
            .filter(
                HrmOffSwapRequest.restaurant_id == mr.restaurant_id,
                HrmOffSwapRequest.status == "PENDING_ADMIN",
                HrmOffSwapRequest.is_deleted == False,
            )
            .count()
        )
        return HrmMonthlyRosterResponse(
            id=mr.id,
            month_year=mr.month_year,
            branch_id=mr.branch_id,
            status=mr.status,
            submission_deadline=mr.submission_deadline,
            opened_at=mr.opened_at,
            published_at=mr.published_at,
            notes=mr.notes or "",
            request_count=req_count,
            pending_swap_count=pending_swaps,
        )

    def _format_swap(self, s: HrmOffSwapRequest) -> HrmOffSwapResponse:
        return HrmOffSwapResponse(
            id=s.id,
            branch_id=s.branch_id,
            role_id=s.role_id,
            role_name=s.role.name if s.role else "",
            requester_user_id=s.requester_user_id,
            requester_user_name=s.requester_user.name if s.requester_user else "",
            requester_date=s.requester_date,
            target_user_id=s.target_user_id,
            target_user_name=s.target_user.name if s.target_user else "",
            target_date=s.target_date,
            status=s.status,
            reason=s.reason or "",
            admin_note=s.admin_note or "",
            created_at=s.created_at.isoformat() if s.created_at else None,
        )

    # ----------------- Monthly Roster Lifecycle (Admin) -----------------
    def list_monthly_rosters(
        self, db: Session, user: User, branch_id: Optional[int] = None
    ) -> list[HrmMonthlyRosterResponse]:
        rest_id = self._resolve_restaurant_id(user)
        q = db.query(HrmMonthlyRoster).filter(
            HrmMonthlyRoster.restaurant_id == rest_id,
            HrmMonthlyRoster.is_deleted == False,
        )
        if branch_id is not None:
            q = q.filter(HrmMonthlyRoster.branch_id == branch_id)
        rows = q.order_by(HrmMonthlyRoster.month_year.desc()).all()
        return [self._format_monthly(db, mr) for mr in rows]

    def upsert_monthly_roster(
        self, db: Session, user: User, payload: HrmMonthlyRosterUpsert
    ) -> HrmMonthlyRosterResponse:
        rest_id = self._resolve_restaurant_id(user)
        _month_bounds(payload.month_year)

        today = date.today()
        current_month = today.strftime("%Y-%m")
        if payload.status == "OPEN" and payload.month_year < current_month:
            raise BadRequestException("Cannot open a past month for self-service marking")
        if payload.submission_deadline and payload.submission_deadline < today:
            raise BadRequestException("Submission deadline cannot be in the past")

        q = db.query(HrmMonthlyRoster).filter(
            HrmMonthlyRoster.restaurant_id == rest_id,
            HrmMonthlyRoster.month_year == payload.month_year,
        )
        if payload.branch_id is None:
            q = q.filter(HrmMonthlyRoster.branch_id.is_(None))
        else:
            q = q.filter(HrmMonthlyRoster.branch_id == payload.branch_id)
        mr = q.first()

        if not mr:
            mr = HrmMonthlyRoster(
                restaurant_id=rest_id,
                branch_id=payload.branch_id,
                month_year=payload.month_year,
            )
            db.add(mr)
        elif mr.is_deleted:
            # Restore soft-deleted row to satisfy uq_hrm_monthly_roster_scope
            mr.is_deleted = False
            mr.deleted_at = None
            mr.opened_at = None
            mr.published_at = None
            mr.published_by_id = None

        prev_status = mr.status
        mr.status = payload.status
        mr.submission_deadline = payload.submission_deadline
        mr.notes = (payload.notes or "").strip()

        if payload.status == "OPEN" and prev_status != "OPEN":
            mr.opened_at = date.today()
        if payload.status == "PUBLISHED":
            mr.published_at = date.today()
            mr.published_by_id = user.id

        db.commit()
        db.refresh(mr)
        return self._format_monthly(db, mr)

    def delete_monthly_roster(self, db: Session, user: User, monthly_roster_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        mr = (
            db.query(HrmMonthlyRoster)
            .filter(
                HrmMonthlyRoster.id == monthly_roster_id,
                HrmMonthlyRoster.restaurant_id == rest_id,
                HrmMonthlyRoster.is_deleted == False,
            )
            .first()
        )
        if not mr:
            raise NotFoundException("Monthly roster not found")
        mr.is_deleted = True
        db.query(HrmRosterRequest).filter(
            HrmRosterRequest.monthly_roster_id == mr.id,
            HrmRosterRequest.is_deleted == False,
        ).update({"is_deleted": True}, synchronize_session="fetch")

        # Also soft-delete all filled roster entries for this month & branch
        import calendar
        y, m = map(int, mr.month_year.split("-"))
        start_d = date(y, m, 1)
        end_d = date(y, m, calendar.monthrange(y, m)[1])
        entry_q = db.query(HrmRosterEntry).filter(
            HrmRosterEntry.restaurant_id == rest_id,
            HrmRosterEntry.roster_date >= start_d,
            HrmRosterEntry.roster_date <= end_d,
            HrmRosterEntry.is_deleted == False,
        )
        if mr.branch_id is not None:
            entry_q = entry_q.filter(
                (HrmRosterEntry.branch_id == mr.branch_id) | (HrmRosterEntry.branch_id.is_(None))
            )
        entry_q.update({"is_deleted": True}, synchronize_session="fetch")
        db.commit()

    # ----------------- Staffing Requirements (Admin) -----------------
    def list_staffing_requirements(
        self, db: Session, user: User, branch_id: Optional[int] = None
    ) -> list[HrmStaffingRequirementResponse]:
        rest_id = self._resolve_restaurant_id(user)
        q = (
            db.query(HrmStaffingRequirement)
            .options(joinedload(HrmStaffingRequirement.role), joinedload(HrmStaffingRequirement.shift))
            .filter(
                HrmStaffingRequirement.restaurant_id == rest_id,
                HrmStaffingRequirement.is_deleted == False,
            )
        )
        if branch_id is not None:
            q = q.filter(
                (HrmStaffingRequirement.branch_id == branch_id)
                | (HrmStaffingRequirement.branch_id.is_(None))
            )
        rows = q.order_by(
            HrmStaffingRequirement.specific_date.asc().nulls_first(),
            HrmStaffingRequirement.day_of_week.asc().nulls_first(),
        ).all()
        return [
            HrmStaffingRequirementResponse(
                id=r.id,
                branch_id=r.branch_id,
                role_id=r.role_id,
                role_name=r.role.name if r.role else "",
                shift_id=r.shift_id,
                shift_name=r.shift.name if r.shift else "",
                shift_time=(
                    f"{r.shift.start_time.strftime('%H:%M')}–{r.shift.end_time.strftime('%H:%M')}"
                    if r.shift
                    else ""
                ),
                day_of_week=r.day_of_week,
                specific_date=r.specific_date,
                required_count=r.required_count,
            )
            for r in rows
        ]

    def create_staffing_requirement(
        self, db: Session, user: User, payload: HrmStaffingRequirementCreate
    ) -> HrmStaffingRequirementResponse:
        rest_id = self._resolve_restaurant_id(user)
        if payload.day_of_week is None and payload.specific_date is None:
            raise BadRequestException("Select either a day of week or a specific date override")

        # Update existing rule for same scope if present
        q = db.query(HrmStaffingRequirement).filter(
            HrmStaffingRequirement.restaurant_id == rest_id,
            HrmStaffingRequirement.role_id == payload.role_id,
            HrmStaffingRequirement.shift_id == payload.shift_id,
            HrmStaffingRequirement.is_deleted == False,
        )
        q = q.filter(HrmStaffingRequirement.branch_id == payload.branch_id) if payload.branch_id else q.filter(HrmStaffingRequirement.branch_id.is_(None))
        q = q.filter(HrmStaffingRequirement.specific_date == payload.specific_date) if payload.specific_date else q.filter(HrmStaffingRequirement.specific_date.is_(None))
        q = q.filter(HrmStaffingRequirement.day_of_week == payload.day_of_week) if payload.day_of_week is not None else q.filter(HrmStaffingRequirement.day_of_week.is_(None))

        row = q.first()
        if not row:
            row = HrmStaffingRequirement(
                restaurant_id=rest_id,
                branch_id=payload.branch_id,
                role_id=payload.role_id,
                shift_id=payload.shift_id,
                day_of_week=payload.day_of_week,
                specific_date=payload.specific_date,
                required_count=payload.required_count,
            )
            db.add(row)
        else:
            row.required_count = payload.required_count

        db.commit()
        reloaded = (
            db.query(HrmStaffingRequirement)
            .options(joinedload(HrmStaffingRequirement.role), joinedload(HrmStaffingRequirement.shift))
            .filter(HrmStaffingRequirement.id == row.id)
            .first()
        )
        return HrmStaffingRequirementResponse(
            id=reloaded.id,
            branch_id=reloaded.branch_id,
            role_id=reloaded.role_id,
            role_name=reloaded.role.name if reloaded.role else "",
            shift_id=reloaded.shift_id,
            shift_name=reloaded.shift.name if reloaded.shift else "",
            shift_time=(
                f"{reloaded.shift.start_time.strftime('%H:%M')}–{reloaded.shift.end_time.strftime('%H:%M')}"
                if reloaded.shift
                else ""
            ),
            day_of_week=reloaded.day_of_week,
            specific_date=reloaded.specific_date,
            required_count=reloaded.required_count,
        )

    def delete_staffing_requirement(self, db: Session, user: User, req_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        row = (
            db.query(HrmStaffingRequirement)
            .filter(
                HrmStaffingRequirement.id == req_id,
                HrmStaffingRequirement.restaurant_id == rest_id,
                HrmStaffingRequirement.is_deleted == False,
            )
            .first()
        )
        if not row:
            raise NotFoundException("Staffing requirement not found")
        row.is_deleted = True
        db.commit()

    # ----------------- Self-Service My Roster (All Staff) -----------------
    def list_visible_months_for_staff(
        self, db: Session, user: User, branch_id: Optional[int] = None
    ) -> list[HrmMonthlyRosterResponse]:
        rest_id = self._resolve_restaurant_id(user)
        q = db.query(HrmMonthlyRoster).filter(
            HrmMonthlyRoster.restaurant_id == rest_id,
            HrmMonthlyRoster.status.in_(["OPEN", "LOCKED", "PUBLISHED"]),
            HrmMonthlyRoster.is_deleted == False,
        )
        if branch_id is not None:
            q = q.filter(
                (HrmMonthlyRoster.branch_id == branch_id)
                | (HrmMonthlyRoster.branch_id.is_(None))
            )
        rows = q.order_by(HrmMonthlyRoster.month_year.asc()).all()
        return [self._format_monthly(db, mr) for mr in rows]

    def _find_monthly_roster(
        self, db: Session, rest_id: int, month_year: str, branch_id: Optional[int]
    ) -> Optional[HrmMonthlyRoster]:
        if branch_id is not None:
            mr = (
                db.query(HrmMonthlyRoster)
                .filter(
                    HrmMonthlyRoster.restaurant_id == rest_id,
                    HrmMonthlyRoster.branch_id == branch_id,
                    HrmMonthlyRoster.month_year == month_year,
                    HrmMonthlyRoster.is_deleted == False,
                )
                .first()
            )
            if mr:
                return mr
        null_branch = (
            db.query(HrmMonthlyRoster)
            .filter(
                HrmMonthlyRoster.restaurant_id == rest_id,
                HrmMonthlyRoster.branch_id.is_(None),
                HrmMonthlyRoster.month_year == month_year,
                HrmMonthlyRoster.is_deleted == False,
            )
            .first()
        )
        if null_branch or branch_id is not None:
            return null_branch
        # Staff with no active branch context fall back to restaurant's monthly roster
        return (
            db.query(HrmMonthlyRoster)
            .filter(
                HrmMonthlyRoster.restaurant_id == rest_id,
                HrmMonthlyRoster.month_year == month_year,
                HrmMonthlyRoster.is_deleted == False,
            )
            .order_by(HrmMonthlyRoster.id.desc())
            .first()
        )

    def get_my_roster(
        self, db: Session, user: User, month_year: str, branch_id: Optional[int] = None
    ) -> HrmMyRosterBundle:
        rest_id = self._resolve_restaurant_id(user)
        start_d, end_d = _month_bounds(month_year)
        year_start, year_end = date(start_d.year, 1, 1), date(start_d.year, 12, 31)

        role_id, role_name = self._get_user_role(db, user)
        pol = None
        if role_id:
            pol = (
                db.query(HrmRolePolicy)
                .filter(
                    HrmRolePolicy.restaurant_id == rest_id,
                    HrmRolePolicy.role_id == role_id,
                    HrmRolePolicy.is_deleted == False,
                )
                .first()
            )

        monthly_allowed = float(pol.monthly_off_days) if pol else 4.0
        annual_allowed = float(pol.annual_leave_days) if pol else 14.0
        grace_minutes = int(pol.grace_minutes) if (pol and pol.grace_minutes is not None) else 10
        max_weekly_hours = float(pol.max_weekly_hours) if (pol and pol.max_weekly_hours is not None) else 48.0
        overtime_eligible = bool(pol.overtime_eligible) if (pol and pol.overtime_eligible is not None) else True

        holiday_types = (
            db.query(HrmHolidayType)
            .filter(HrmHolidayType.restaurant_id == rest_id, HrmHolidayType.is_deleted == False, HrmHolidayType.is_active == True)
            .order_by(HrmHolidayType.id.asc())
            .all()
        )
        shifts = (
            db.query(HrmShift)
            .filter(HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False, HrmShift.is_active == True)
            .order_by(HrmShift.start_time.asc())
            .all()
        )

        mr = self._find_monthly_roster(db, rest_id, month_year, branch_id)

        # User's requests for this month
        my_requests: list[HrmRosterRequest] = []
        if mr:
            my_requests = (
                db.query(HrmRosterRequest)
                .options(
                    joinedload(HrmRosterRequest.user).joinedload(User.role_rel),
                    joinedload(HrmRosterRequest.holiday_type),
                    joinedload(HrmRosterRequest.shift),
                )
                .filter(
                    HrmRosterRequest.monthly_roster_id == mr.id,
                    HrmRosterRequest.user_id == user.id,
                    HrmRosterRequest.is_deleted == False,
                )
                .order_by(HrmRosterRequest.roster_date.asc())
                .all()
            )

        # Quota usage from both finalized OFF entries and pending/approved requests this month & year
        quota_rows = (
            db.query(HrmRoleLeaveQuota)
            .filter(
                HrmRoleLeaveQuota.restaurant_id == rest_id,
                HrmRoleLeaveQuota.role_id == role_id,
                HrmRoleLeaveQuota.is_deleted == False,
            )
            .all()
            if role_id
            else []
        )
        quota_map = {q.holiday_type_id: q for q in quota_rows}

        off_entries_year = (
            db.query(HrmRosterEntry)
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.user_id == user.id,
                HrmRosterEntry.entry_kind == "OFF",
                HrmRosterEntry.roster_date >= year_start,
                HrmRosterEntry.roster_date <= year_end,
                HrmRosterEntry.is_deleted == False,
            )
            .all()
        )

        monthly_used_by_ht: dict[int, float] = {}
        annual_used_by_ht: dict[int, float] = {}
        monthly_off_used = 0.0
        seen_dates_month: set[date] = set()

        for e in off_entries_year:
            w = 1.0 if e.day_portion == "FULL_DAY" else 0.5
            if e.holiday_type_id:
                annual_used_by_ht[e.holiday_type_id] = annual_used_by_ht.get(e.holiday_type_id, 0.0) + w
            if start_d <= e.roster_date <= end_d:
                seen_dates_month.add(e.roster_date)
                monthly_off_used += w
                if e.holiday_type_id:
                    monthly_used_by_ht[e.holiday_type_id] = monthly_used_by_ht.get(e.holiday_type_id, 0.0) + w

        for req in my_requests:
            if req.request_kind == "OFF" and req.status != "REJECTED" and req.roster_date not in seen_dates_month:
                w = 1.0 if req.day_portion == "FULL_DAY" else 0.5
                monthly_off_used += w
                if req.holiday_type_id:
                    monthly_used_by_ht[req.holiday_type_id] = monthly_used_by_ht.get(req.holiday_type_id, 0.0) + w
                    annual_used_by_ht[req.holiday_type_id] = annual_used_by_ht.get(req.holiday_type_id, 0.0) + w

        quotas_out = [
            HrmMyQuotaItem(
                holiday_type_id=ht.id,
                holiday_type_name=ht.name,
                is_paid=ht.is_paid,
                allow_half_day=ht.allow_half_day,
                color=ht.color,
                monthly_allowed=float(quota_map[ht.id].monthly_allowance) if ht.id in quota_map else 0.0,
                monthly_used=round(monthly_used_by_ht.get(ht.id, 0.0), 1),
                annual_allowed=float(quota_map[ht.id].annual_allowance) if ht.id in quota_map else 0.0,
                annual_used=round(annual_used_by_ht.get(ht.id, 0.0), 1),
                max_consecutive_days=quota_map[ht.id].max_consecutive_days if ht.id in quota_map else None,
            )
            for ht in holiday_types
        ]

        # Published schedule (own + team)
        my_sched: list[HrmRosterEntryResponse] = []
        team_sched: list[HrmRosterEntryResponse] = []
        if mr and mr.status == "PUBLISHED":
            entries = (
                db.query(HrmRosterEntry)
                .options(
                    joinedload(HrmRosterEntry.user),
                    joinedload(HrmRosterEntry.shift),
                    joinedload(HrmRosterEntry.holiday_type),
                )
                .filter(
                    HrmRosterEntry.restaurant_id == rest_id,
                    HrmRosterEntry.roster_date >= start_d,
                    HrmRosterEntry.roster_date <= end_d,
                    HrmRosterEntry.is_deleted == False,
                )
                .order_by(HrmRosterEntry.roster_date.asc())
                .all()
            )
            for e in entries:
                fe = self._format_entry(e)
                team_sched.append(fe)
                if e.user_id == user.id:
                    my_sched.append(fe)

        # Same-role peers for off-day swap
        peers: list[HrmPeerInfo] = []
        if role_id:
            peer_users = (
                db.query(User)
                .filter(
                    User.restaurant_id == rest_id,
                    User.role_id == role_id,
                    User.id != user.id,
                    User.is_deleted == False,
                )
                .order_by(User.name.asc())
                .all()
            )
            peers = [
                HrmPeerInfo(id=p.id, name=p.name, role_id=role_id, role_name=role_name)
                for p in peer_users
            ]

        return HrmMyRosterBundle(
            month_year=month_year,
            monthly_roster=self._format_monthly(db, mr) if mr else None,
            role_name=role_name,
            role_id=role_id,
            monthly_off_allowed=monthly_allowed,
            monthly_off_used=round(monthly_off_used, 1),
            annual_leave_allowed=annual_allowed,
            grace_minutes=grace_minutes,
            max_weekly_hours=max_weekly_hours,
            overtime_eligible=overtime_eligible,
            quotas=quotas_out,
            holiday_types=[HrmHolidayTypeResponse.model_validate(h) for h in holiday_types],
            shifts=[self._format_shift(s) for s in shifts],
            my_requests=[self._format_request(r) for r in my_requests],
            my_schedule=my_sched,
            team_schedule=team_sched,
            same_role_peers=peers,
        )

    def create_my_roster_request(
        self, db: Session, user: User, payload: HrmRosterRequestCreate
    ) -> HrmRosterRequestResponse:
        rest_id = self._resolve_restaurant_id(user)
        start_d, end_d = _month_bounds(payload.month_year)
        if not (start_d <= payload.roster_date <= end_d):
            raise BadRequestException("Selected date must be within the requested month")
        if payload.roster_date < date.today():
            raise BadRequestException("Cannot mark a past date")

        mr = self._find_monthly_roster(db, rest_id, payload.month_year, payload.branch_id)
        if not mr or mr.status != "OPEN":
            raise BadRequestException("This month's roster is not currently open for self-service marking")
        if mr.submission_deadline and date.today() > mr.submission_deadline:
            raise BadRequestException(f"Submission deadline ({mr.submission_deadline}) has passed")

        # Duplicate check for same date
        existing = (
            db.query(HrmRosterRequest)
            .filter(
                HrmRosterRequest.monthly_roster_id == mr.id,
                HrmRosterRequest.user_id == user.id,
                HrmRosterRequest.roster_date == payload.roster_date,
                HrmRosterRequest.is_deleted == False,
            )
            .first()
        )
        if existing:
            raise ConflictException("You already have a marking for this date. Remove it first to change.")

        if payload.request_kind == "OFF":
            if not payload.holiday_type_id:
                raise BadRequestException("Please select a holiday / off-day type")
            ht = (
                db.query(HrmHolidayType)
                .filter(
                    HrmHolidayType.id == payload.holiday_type_id,
                    HrmHolidayType.restaurant_id == rest_id,
                    HrmHolidayType.is_deleted == False,
                )
                .first()
            )
            if not ht:
                raise NotFoundException("Holiday type not found")
            if payload.day_portion != "FULL_DAY" and not ht.allow_half_day:
                raise BadRequestException(f"'{ht.name}' only allows Full Day requests")

            role_id, _ = self._get_user_role(db, user)
            pol = (
                db.query(HrmRolePolicy)
                .filter(
                    HrmRolePolicy.restaurant_id == rest_id,
                    HrmRolePolicy.role_id == role_id,
                    HrmRolePolicy.is_deleted == False,
                )
                .first()
                if role_id
                else None
            )
            new_weight = 1.0 if payload.day_portion == "FULL_DAY" else 0.5

            # Check monthly total off-day quota
            monthly_allowed = float(pol.monthly_off_days) if pol else 4.0
            month_reqs = (
                db.query(HrmRosterRequest)
                .filter(
                    HrmRosterRequest.monthly_roster_id == mr.id,
                    HrmRosterRequest.user_id == user.id,
                    HrmRosterRequest.request_kind == "OFF",
                    HrmRosterRequest.status != "REJECTED",
                    HrmRosterRequest.is_deleted == False,
                )
                .all()
            )
            current_month_total = sum(1.0 if r.day_portion == "FULL_DAY" else 0.5 for r in month_reqs)
            if current_month_total + new_weight > monthly_allowed:
                raise BadRequestException(
                    f"Monthly off-day limit reached ({current_month_total}/{monthly_allowed} days used)"
                )

            # Check per-holiday-type role quota (monthly, annual, max consecutive)
            if role_id:
                quota = (
                    db.query(HrmRoleLeaveQuota)
                    .filter(
                        HrmRoleLeaveQuota.restaurant_id == rest_id,
                        HrmRoleLeaveQuota.role_id == role_id,
                        HrmRoleLeaveQuota.holiday_type_id == ht.id,
                        HrmRoleLeaveQuota.is_deleted == False,
                    )
                    .first()
                )
                if quota:
                    ht_month_used = sum(
                        1.0 if r.day_portion == "FULL_DAY" else 0.5
                        for r in month_reqs
                        if r.holiday_type_id == ht.id
                    )
                    if float(quota.monthly_allowance) > 0 and ht_month_used + new_weight > float(quota.monthly_allowance):
                        raise BadRequestException(
                            f"Monthly '{ht.name}' limit reached ({ht_month_used}/{float(quota.monthly_allowance)} days)"
                        )
                    if quota.max_consecutive_days:
                        same_type_dates = {
                            r.roster_date for r in month_reqs if r.holiday_type_id == ht.id
                        }
                        same_type_dates.add(payload.roster_date)
                        streak = 1
                        d = payload.roster_date - timedelta(days=1)
                        while d in same_type_dates:
                            streak += 1
                            d -= timedelta(days=1)
                        d = payload.roster_date + timedelta(days=1)
                        while d in same_type_dates:
                            streak += 1
                            d += timedelta(days=1)
                        if streak > quota.max_consecutive_days:
                            raise BadRequestException(
                                f"Max consecutive '{ht.name}' days for your role is {quota.max_consecutive_days}"
                            )

        req = HrmRosterRequest(
            restaurant_id=rest_id,
            monthly_roster_id=mr.id,
            user_id=user.id,
            roster_date=payload.roster_date,
            request_kind=payload.request_kind,
            holiday_type_id=payload.holiday_type_id if payload.request_kind == "OFF" else None,
            shift_id=payload.shift_id if payload.request_kind == "PREFERRED_SHIFT" else None,
            day_portion=payload.day_portion if payload.request_kind == "OFF" else "FULL_DAY",
            status="PENDING",
            notes=(payload.notes or "").strip(),
        )
        db.add(req)
        db.commit()

        reloaded = (
            db.query(HrmRosterRequest)
            .options(
                joinedload(HrmRosterRequest.user).joinedload(User.role_rel),
                joinedload(HrmRosterRequest.holiday_type),
                joinedload(HrmRosterRequest.shift),
            )
            .filter(HrmRosterRequest.id == req.id)
            .first()
        )
        return self._format_request(reloaded)

    def delete_my_roster_request(self, db: Session, user: User, req_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        req = (
            db.query(HrmRosterRequest)
            .filter(
                HrmRosterRequest.id == req_id,
                HrmRosterRequest.restaurant_id == rest_id,
                HrmRosterRequest.user_id == user.id,
                HrmRosterRequest.is_deleted == False,
            )
            .first()
        )
        if not req:
            raise NotFoundException("Request not found")
        mr = db.query(HrmMonthlyRoster).filter(HrmMonthlyRoster.id == req.monthly_roster_id).first()
        if mr and mr.status != "OPEN":
            raise BadRequestException("Cannot remove markings after the roster is locked or published")
        req.is_deleted = True
        db.commit()

    def list_all_requests_for_month(
        self, db: Session, user: User, monthly_roster_id: int
    ) -> list[HrmRosterRequestResponse]:
        rest_id = self._resolve_restaurant_id(user)
        rows = (
            db.query(HrmRosterRequest)
            .options(
                joinedload(HrmRosterRequest.user).joinedload(User.role_rel),
                joinedload(HrmRosterRequest.holiday_type),
                joinedload(HrmRosterRequest.shift),
            )
            .filter(
                HrmRosterRequest.restaurant_id == rest_id,
                HrmRosterRequest.monthly_roster_id == monthly_roster_id,
                HrmRosterRequest.is_deleted == False,
            )
            .order_by(HrmRosterRequest.roster_date.asc())
            .all()
        )
        return [self._format_request(r) for r in rows]

    # ----------------- Mutual Off-Day Swaps (Same Role) -----------------
    def list_swaps(
        self,
        db: Session,
        user: User,
        include_all: bool = False,
        skip: int = 0,
        limit: int | None = None,
    ) -> list[HrmOffSwapResponse] | tuple[int, list[HrmOffSwapResponse]]:
        rest_id = self._resolve_restaurant_id(user)
        q = (
            db.query(HrmOffSwapRequest)
            .options(
                joinedload(HrmOffSwapRequest.role),
                joinedload(HrmOffSwapRequest.requester_user),
                joinedload(HrmOffSwapRequest.target_user),
            )
            .filter(
                HrmOffSwapRequest.restaurant_id == rest_id,
                HrmOffSwapRequest.is_deleted == False,
            )
        )
        if not include_all:
            q = q.filter(
                (HrmOffSwapRequest.requester_user_id == user.id)
                | (HrmOffSwapRequest.target_user_id == user.id)
            )
        ordered = q.order_by(HrmOffSwapRequest.created_at.desc(), HrmOffSwapRequest.id.desc())
        if limit is not None:
            total = ordered.count()
            rows = ordered.offset(skip).limit(limit).all()
            return total, [self._format_swap(s) for s in rows]
        rows = ordered.all()
        return [self._format_swap(s) for s in rows]

    def create_swap_request(
        self, db: Session, user: User, payload: HrmOffSwapCreate
    ) -> HrmOffSwapResponse:
        rest_id = self._resolve_restaurant_id(user)
        if payload.target_user_id == user.id:
            raise BadRequestException("Cannot swap an off day with yourself")
        if payload.requester_date < date.today() or payload.target_date < date.today():
            raise BadRequestException("Cannot swap past dates")

        target = (
            db.query(User)
            .filter(
                User.id == payload.target_user_id,
                User.restaurant_id == rest_id,
                User.is_deleted == False,
            )
            .first()
        )
        if not target:
            raise NotFoundException("Target coworker not found")

        my_role_id, my_role_name = self._get_user_role(db, user)
        target_role_id, target_role_name = self._get_user_role(db, target)
        if not my_role_id or my_role_id != target_role_id:
            raise BadRequestException(
                f"Off-day swaps are only allowed between staff with the same role ({my_role_name} vs {target_role_name})"
            )

        swap = HrmOffSwapRequest(
            restaurant_id=rest_id,
            branch_id=payload.branch_id,
            role_id=my_role_id,
            requester_user_id=user.id,
            requester_date=payload.requester_date,
            target_user_id=target.id,
            target_date=payload.target_date,
            status="PENDING_PEER",
            reason=(payload.reason or "").strip(),
        )
        db.add(swap)
        db.commit()

        reloaded = (
            db.query(HrmOffSwapRequest)
            .options(
                joinedload(HrmOffSwapRequest.role),
                joinedload(HrmOffSwapRequest.requester_user),
                joinedload(HrmOffSwapRequest.target_user),
            )
            .filter(HrmOffSwapRequest.id == swap.id)
            .first()
        )
        return self._format_swap(reloaded)

    def respond_to_swap(
        self, db: Session, user: User, swap_id: int, action: str
    ) -> HrmOffSwapResponse:
        rest_id = self._resolve_restaurant_id(user)
        swap = (
            db.query(HrmOffSwapRequest)
            .filter(
                HrmOffSwapRequest.id == swap_id,
                HrmOffSwapRequest.restaurant_id == rest_id,
                HrmOffSwapRequest.is_deleted == False,
            )
            .first()
        )
        if not swap:
            raise NotFoundException("Swap request not found")
        if swap.target_user_id != user.id:
            raise AuthorizationException("Only the requested coworker can respond to this swap")
        if swap.status != "PENDING_PEER":
            raise BadRequestException(f"Swap is already {swap.status}")

        swap.status = "PENDING_ADMIN" if action == "ACCEPT" else "REJECTED"
        db.commit()

        reloaded = (
            db.query(HrmOffSwapRequest)
            .options(
                joinedload(HrmOffSwapRequest.role),
                joinedload(HrmOffSwapRequest.requester_user),
                joinedload(HrmOffSwapRequest.target_user),
            )
            .filter(HrmOffSwapRequest.id == swap.id)
            .first()
        )
        return self._format_swap(reloaded)

    def review_swap_by_admin(
        self, db: Session, admin: User, swap_id: int, action: str, admin_note: str = ""
    ) -> HrmOffSwapResponse:
        rest_id = self._resolve_restaurant_id(admin)
        swap = (
            db.query(HrmOffSwapRequest)
            .filter(
                HrmOffSwapRequest.id == swap_id,
                HrmOffSwapRequest.restaurant_id == rest_id,
                HrmOffSwapRequest.is_deleted == False,
            )
            .first()
        )
        if not swap:
            raise NotFoundException("Swap request not found")
        if swap.status not in ("PENDING_ADMIN", "PENDING_PEER"):
            raise BadRequestException(f"Swap is already {swap.status}")

        swap.reviewed_by_id = admin.id
        swap.admin_note = (admin_note or "").strip()

        if action == "REJECT":
            swap.status = "REJECTED"
        else:
            # Atomically swap roster entries for requester_date and target_date
            req_entry_a = (
                db.query(HrmRosterEntry)
                .filter(
                    HrmRosterEntry.restaurant_id == rest_id,
                    HrmRosterEntry.user_id == swap.requester_user_id,
                    HrmRosterEntry.roster_date == swap.requester_date,
                    HrmRosterEntry.is_deleted == False,
                )
                .first()
            )
            tgt_entry_a = (
                db.query(HrmRosterEntry)
                .filter(
                    HrmRosterEntry.restaurant_id == rest_id,
                    HrmRosterEntry.user_id == swap.target_user_id,
                    HrmRosterEntry.roster_date == swap.requester_date,
                    HrmRosterEntry.is_deleted == False,
                )
                .first()
            )
            req_entry_b = (
                db.query(HrmRosterEntry)
                .filter(
                    HrmRosterEntry.restaurant_id == rest_id,
                    HrmRosterEntry.user_id == swap.requester_user_id,
                    HrmRosterEntry.roster_date == swap.target_date,
                    HrmRosterEntry.is_deleted == False,
                )
                .first()
            )
            tgt_entry_b = (
                db.query(HrmRosterEntry)
                .filter(
                    HrmRosterEntry.restaurant_id == rest_id,
                    HrmRosterEntry.user_id == swap.target_user_id,
                    HrmRosterEntry.roster_date == swap.target_date,
                    HrmRosterEntry.is_deleted == False,
                )
                .first()
            )
            # Swap owners on requester_date
            if req_entry_a:
                req_entry_a.user_id = swap.target_user_id
            if tgt_entry_a:
                tgt_entry_a.user_id = swap.requester_user_id
            # Swap owners on target_date
            if req_entry_b:
                req_entry_b.user_id = swap.target_user_id
            if tgt_entry_b:
                tgt_entry_b.user_id = swap.requester_user_id

            swap.status = "APPROVED"

        db.commit()
        reloaded = (
            db.query(HrmOffSwapRequest)
            .options(
                joinedload(HrmOffSwapRequest.role),
                joinedload(HrmOffSwapRequest.requester_user),
                joinedload(HrmOffSwapRequest.target_user),
            )
            .filter(HrmOffSwapRequest.id == swap.id)
            .first()
        )
        return self._format_swap(reloaded)

    def cancel_swap(self, db: Session, user: User, swap_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        swap = (
            db.query(HrmOffSwapRequest)
            .filter(
                HrmOffSwapRequest.id == swap_id,
                HrmOffSwapRequest.restaurant_id == rest_id,
                HrmOffSwapRequest.requester_user_id == user.id,
                HrmOffSwapRequest.is_deleted == False,
            )
            .first()
        )
        if not swap:
            raise NotFoundException("Swap request not found")
        if swap.status not in ("PENDING_PEER", "PENDING_ADMIN"):
            raise BadRequestException("Only pending swaps can be cancelled")
        swap.status = "CANCELLED"
        db.commit()

    # ----------------- Auto-Fill & Gap Detection -----------------
    def _effective_requirements_for_date(
        self, reqs: list[HrmStaffingRequirement], target_date: date
    ) -> dict[tuple[int, int], int]:
        """Returns {(role_id, shift_id): required_count} with specific_date overriding day_of_week."""
        result: dict[tuple[int, int], int] = {}
        wd = target_date.weekday()
        for r in reqs:
            if r.specific_date is None and r.day_of_week == wd:
                result[(r.role_id, r.shift_id)] = r.required_count
        for r in reqs:
            if r.specific_date == target_date:
                result[(r.role_id, r.shift_id)] = r.required_count
        return result

    def compute_gaps(
        self, db: Session, user: User, monthly_roster_id: int
    ) -> list[HrmGapItem]:
        rest_id = self._resolve_restaurant_id(user)
        mr = (
            db.query(HrmMonthlyRoster)
            .filter(
                HrmMonthlyRoster.id == monthly_roster_id,
                HrmMonthlyRoster.restaurant_id == rest_id,
                HrmMonthlyRoster.is_deleted == False,
            )
            .first()
        )
        if not mr:
            raise NotFoundException("Monthly roster not found")

        start_d, end_d = _month_bounds(mr.month_year)
        reqs = (
            db.query(HrmStaffingRequirement)
            .options(joinedload(HrmStaffingRequirement.role), joinedload(HrmStaffingRequirement.shift))
            .filter(
                HrmStaffingRequirement.restaurant_id == rest_id,
                HrmStaffingRequirement.is_deleted == False,
            )
            .all()
        )
        role_names = {r.role_id: r.role.name for r in reqs if r.role}
        shift_names = {r.shift_id: r.shift.name for r in reqs if r.shift}

        entries = (
            db.query(HrmRosterEntry)
            .options(joinedload(HrmRosterEntry.user))
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.roster_date >= start_d,
                HrmRosterEntry.roster_date <= end_d,
                HrmRosterEntry.entry_kind == "SHIFT",
                HrmRosterEntry.is_deleted == False,
            )
            .all()
        )
        assigned_map: dict[tuple[date, int, int], int] = {}
        for e in entries:
            if e.user and e.user.role_id and e.shift_id:
                key = (e.roster_date, e.user.role_id, e.shift_id)
                assigned_map[key] = assigned_map.get(key, 0) + 1

        gaps: list[HrmGapItem] = []
        d = start_d
        while d <= end_d:
            eff = self._effective_requirements_for_date(reqs, d)
            for (role_id, shift_id), needed in sorted(eff.items()):
                got = assigned_map.get((d, role_id, shift_id), 0)
                if got < needed:
                    gaps.append(
                        HrmGapItem(
                            roster_date=d,
                            shift_id=shift_id,
                            shift_name=shift_names.get(shift_id, ""),
                            role_id=role_id,
                            role_name=role_names.get(role_id, ""),
                            required=needed,
                            assigned=got,
                            gap=needed - got,
                        )
                    )
            d += timedelta(days=1)
        return gaps

    def auto_fill_month(
        self, db: Session, admin: User, monthly_roster_id: int
    ) -> HrmAutoFillResult:
        rest_id = self._resolve_restaurant_id(admin)
        mr = (
            db.query(HrmMonthlyRoster)
            .filter(
                HrmMonthlyRoster.id == monthly_roster_id,
                HrmMonthlyRoster.restaurant_id == rest_id,
                HrmMonthlyRoster.is_deleted == False,
            )
            .first()
        )
        if not mr:
            raise NotFoundException("Monthly roster not found")

        start_d, end_d = _month_bounds(mr.month_year)

        staff = (
            db.query(User)
            .options(joinedload(User.role_rel))
            .filter(
                User.restaurant_id == rest_id,
                User.is_deleted == False,
                User.role != UserRole.SUPER_ADMIN.value,
            )
            .all()
        )
        staff_by_role: dict[int, list[User]] = {}
        user_by_id: dict[int, User] = {}
        for u in staff:
            user_by_id[u.id] = u
            if u.role_id:
                staff_by_role.setdefault(u.role_id, []).append(u)

        policies = (
            db.query(HrmRolePolicy)
            .filter(HrmRolePolicy.restaurant_id == rest_id, HrmRolePolicy.is_deleted == False)
            .all()
        )
        pol_by_role = {p.role_id: p for p in policies}

        shifts = (
            db.query(HrmShift)
            .filter(HrmShift.restaurant_id == rest_id, HrmShift.is_deleted == False)
            .all()
        )
        shift_hours = {s.id: _shift_duration_hours(s) for s in shifts}

        reqs = (
            db.query(HrmStaffingRequirement)
            .options(joinedload(HrmStaffingRequirement.role), joinedload(HrmStaffingRequirement.shift))
            .filter(
                HrmStaffingRequirement.restaurant_id == rest_id,
                HrmStaffingRequirement.is_deleted == False,
            )
            .all()
        )
        role_names = {r.role_id: r.role.name for r in reqs if r.role}
        shift_names = {r.shift_id: r.shift.name for r in reqs if r.shift}

        requests = (
            db.query(HrmRosterRequest)
            .options(joinedload(HrmRosterRequest.user))
            .filter(
                HrmRosterRequest.monthly_roster_id == mr.id,
                HrmRosterRequest.is_deleted == False,
                HrmRosterRequest.status != "REJECTED",
            )
            .all()
        )

        # Load existing roster entries for the month
        existing_entries = (
            db.query(HrmRosterEntry)
            .filter(
                HrmRosterEntry.restaurant_id == rest_id,
                HrmRosterEntry.roster_date >= start_d,
                HrmRosterEntry.roster_date <= end_d,
                HrmRosterEntry.is_deleted == False,
            )
            .all()
        )
        entry_map: dict[tuple[int, date], HrmRosterEntry] = {
            (e.user_id, e.roster_date): e for e in existing_entries
        }

        # Step 1: Detect OFF request conflicts (flag for admin review rather than auto-rejecting)
        off_reqs_by_day_role: dict[tuple[date, int], list[HrmRosterRequest]] = {}
        pref_shift_by_user_day: dict[tuple[int, date], int] = {}
        for r in requests:
            u = user_by_id.get(r.user_id)
            if not u or not u.role_id:
                continue
            if r.request_kind == "OFF":
                off_reqs_by_day_role.setdefault((r.roster_date, u.role_id), []).append(r)
            elif r.request_kind == "PREFERRED_SHIFT" and r.shift_id:
                pref_shift_by_user_day[(r.user_id, r.roster_date)] = r.shift_id

        conflicts: list[HrmConflictItem] = []
        conflicted_keys: set[tuple[date, int]] = set()
        approved_off_count = 0

        d = start_d
        while d <= end_d:
            eff = self._effective_requirements_for_date(reqs, d)
            total_needed_by_role: dict[int, int] = {}
            for (role_id, _shift_id), cnt in eff.items():
                total_needed_by_role[role_id] = total_needed_by_role.get(role_id, 0) + cnt

            for role_id, needed_total in total_needed_by_role.items():
                role_staff = staff_by_role.get(role_id, [])
                off_reqs = off_reqs_by_day_role.get((d, role_id), [])
                if off_reqs and len(role_staff) - len(off_reqs) < needed_total:
                    conflicted_keys.add((d, role_id))
                    conflicts.append(
                        HrmConflictItem(
                            roster_date=d,
                            role_id=role_id,
                            role_name=role_names.get(role_id, ""),
                            message=(
                                f"{len(off_reqs)} staff requested OFF leaving "
                                f"{max(0, len(role_staff) - len(off_reqs))} available for {needed_total} needed"
                            ),
                            request_user_names=[
                                user_by_id[r.user_id].name for r in off_reqs if r.user_id in user_by_id
                            ],
                        )
                    )
            d += timedelta(days=1)

        # Lock in non-conflicted OFF requests
        for (req_date, role_id), off_reqs in off_reqs_by_day_role.items():
            if (req_date, role_id) in conflicted_keys:
                continue
            for r in off_reqs:
                r.status = "APPROVED"
                r.reviewed_by_id = admin.id
                key = (r.user_id, req_date)
                if key not in entry_map:
                    e = HrmRosterEntry(
                        restaurant_id=rest_id,
                        branch_id=mr.branch_id,
                        user_id=r.user_id,
                        roster_date=req_date,
                        entry_kind="OFF",
                        holiday_type_id=r.holiday_type_id,
                        day_portion=r.day_portion,
                        notes=r.notes or "Approved off request",
                        created_by_id=admin.id,
                    )
                    db.add(e)
                    entry_map[key] = e
                    approved_off_count += 1

        # Step 2: Fill remaining shift needs fairly (lowest monthly hours first)
        hours_month: dict[int, float] = {u.id: 0.0 for u in staff}
        hours_week: dict[tuple[int, int], float] = {}
        for e in existing_entries:
            if e.entry_kind == "SHIFT" and e.shift_id:
                hrs = shift_hours.get(e.shift_id, 8.0)
                hours_month[e.user_id] = hours_month.get(e.user_id, 0.0) + hrs
                wk = e.roster_date.isocalendar()[1]
                hours_week[(e.user_id, wk)] = hours_week.get((e.user_id, wk), 0.0) + hrs

        assigned_count = 0
        gaps: list[HrmGapItem] = []

        d = start_d
        while d <= end_d:
            wk = d.isocalendar()[1]
            eff = self._effective_requirements_for_date(reqs, d)
            for (role_id, shift_id), needed in sorted(eff.items()):
                role_staff = staff_by_role.get(role_id, [])
                pol = pol_by_role.get(role_id)
                max_wk_hrs = float(pol.max_weekly_hours) if (pol and pol.max_weekly_hours) else 48.0
                s_hrs = shift_hours.get(shift_id, 8.0)

                already_assigned = sum(
                    1
                    for u in role_staff
                    if (u.id, d) in entry_map
                    and entry_map[(u.id, d)].entry_kind == "SHIFT"
                    and entry_map[(u.id, d)].shift_id == shift_id
                )

                remaining = needed - already_assigned
                if remaining > 0:
                    candidates = [
                        u
                        for u in role_staff
                        if (u.id, d) not in entry_map
                        and hours_week.get((u.id, wk), 0.0) + s_hrs <= max_wk_hrs
                    ]
                    candidates.sort(
                        key=lambda u: (
                            0 if pref_shift_by_user_day.get((u.id, d)) == shift_id else 1,
                            0 if (pol and pol.default_shift_id == shift_id) else 1,
                            hours_month.get(u.id, 0.0),
                        )
                    )
                    for u in candidates[:remaining]:
                        e = HrmRosterEntry(
                            restaurant_id=rest_id,
                            branch_id=mr.branch_id,
                            user_id=u.id,
                            roster_date=d,
                            entry_kind="SHIFT",
                            shift_id=shift_id,
                            day_portion="FULL_DAY",
                            notes="Auto-filled",
                            created_by_id=admin.id,
                        )
                        db.add(e)
                        entry_map[(u.id, d)] = e
                        hours_month[u.id] = hours_month.get(u.id, 0.0) + s_hrs
                        hours_week[(u.id, wk)] = hours_week.get((u.id, wk), 0.0) + s_hrs
                        assigned_count += 1
                        already_assigned += 1

                if already_assigned < needed:
                    gaps.append(
                        HrmGapItem(
                            roster_date=d,
                            shift_id=shift_id,
                            shift_name=shift_names.get(shift_id, ""),
                            role_id=role_id,
                            role_name=role_names.get(role_id, ""),
                            required=needed,
                            assigned=already_assigned,
                            gap=needed - already_assigned,
                        )
                    )
            d += timedelta(days=1)

        db.commit()
        return HrmAutoFillResult(
            month_year=mr.month_year,
            assigned_count=assigned_count,
            approved_off_count=approved_off_count,
            conflicts=conflicts,
            gaps=gaps,
        )
