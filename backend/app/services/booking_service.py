import uuid
from datetime import date, time
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.booking import VenueBooking, VenueSpace, VenueSpaceOption
from app.models.branch import Branch
from app.models.enums import UserRole
from app.models.finance import FinanceEntry
from app.models.user import User
from app.schemas.booking import (
    SpaceAvailabilityResponse,
    SpaceOptionCreate,
    VenueBookingCreate,
    VenueBookingResponse,
    VenueBookingUpdate,
    VenueSpaceCreate,
    VenueSpaceResponse,
    VenueSpaceTreeNode,
    VenueSpaceUpdate,
)
from app.services.finance_service import FinanceService


ACTIVE_BOOKING_STATUSES = ("CONFIRMED", "CHECKED_IN")
DEFAULT_CONDITIONS = ["AC", "NON_AC"]
DEFAULT_FUNCTIONS = ["TV", "Karaoke", "Shisha", "Projector", "Private Bar", "Sound System"]


class BookingService:
    def _resolve_restaurant_id(self, user: User) -> int:
        if user.restaurant_id:
            return user.restaurant_id
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Restaurant context is required for booking operations",
        )

    def _require_space_admin(self, db: Session, user: User) -> None:
        from app.api.deps import _check_user_permission
        from app.api.permissions import BOOKINGS_MANAGE

        if user.role in (
            UserRole.RESTAURANT_OWNER.value,
            UserRole.BRANCH_MANAGER.value,
            UserRole.SUPER_ADMIN.value,
        ) or _check_user_permission(db, user, BOOKINGS_MANAGE):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owners, branch managers, or authorized users can manage floors and VIP rooms",
        )

    def _validate_branch_access(
        self, db: Session, user: User, restaurant_id: int, branch_id: Optional[int]
    ) -> Optional[int]:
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
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found"
                )
        return branch_id

    @staticmethod
    def _normalize_features(features: list[str]) -> list[str]:
        seen: set[str] = set()
        result: list[str] = []
        for f in features:
            cleaned = f.strip()
            if cleaned and cleaned.lower() not in seen:
                seen.add(cleaned.lower())
                result.append(cleaned)
        return result

    @staticmethod
    def _to_booking_response(b: VenueBooking) -> VenueBookingResponse:
        return VenueBookingResponse(
            id=b.id,
            booking_code=b.booking_code,
            restaurant_id=b.restaurant_id,
            branch_id=b.branch_id,
            space_id=b.space_id,
            space_name=b.space.name if b.space else "",
            space_type=b.space.space_type if b.space else "VIP_ROOM",
            space_capacity=b.space.capacity if b.space else 0,
            space_condition=b.space.condition if b.space else "AC",
            space_features=list(b.space.features or []) if b.space else [],
            customer_id=b.customer_id,
            customer_name=b.customer_name,
            customer_phone=b.customer_phone,
            guest_count=b.guest_count,
            booking_date=b.booking_date,
            start_time=b.start_time.strftime("%H:%M"),
            end_time=b.end_time.strftime("%H:%M"),
            status=b.status,
            advance_paid=float(b.advance_paid),
            advance_payment_method=b.advance_payment_method,
            notes=b.notes,
            created_by_name=b.created_by.name if b.created_by else None,
            created_at=b.created_at,
        )

    # ----------------- Spaces (Floors & VIP Rooms) -----------------
    def list_spaces(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        space_type: Optional[str] = None,
        condition: Optional[str] = None,
        min_capacity: Optional[int] = None,
        feature: Optional[str] = None,
        include_inactive: bool = False,
    ) -> list[VenueSpace]:
        restaurant_id = self._resolve_restaurant_id(user)
        effective_branch = self._validate_branch_access(db, user, restaurant_id, branch_id)

        q = db.query(VenueSpace).filter(
            VenueSpace.restaurant_id == restaurant_id,
            VenueSpace.is_deleted == False,
        )
        if not include_inactive:
            q = q.filter(VenueSpace.is_active == True)
        if effective_branch is not None:
            q = q.filter(VenueSpace.branch_id == effective_branch)
        if space_type:
            q = q.filter(VenueSpace.space_type == space_type.upper())
        if condition:
            q = q.filter(VenueSpace.condition.ilike(condition.strip()))
        if min_capacity is not None:
            q = q.filter(VenueSpace.capacity >= min_capacity)

        spaces = q.order_by(VenueSpace.space_type.asc(), VenueSpace.name.asc()).all()
        if feature:
            target = feature.strip().lower()
            spaces = [
                s for s in spaces if any(f.lower() == target for f in (s.features or []))
            ]
        return spaces

    def _validate_parent_hierarchy(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        space_type: str,
        parent_id: Optional[int],
        self_id: Optional[int] = None,
        require_parent: bool = False,
    ) -> None:
        if space_type == "FLOOR":
            if parent_id is not None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="A FLOOR must be a top-level space and cannot have a parent",
                )
            return

        if parent_id is None:
            if require_parent:
                expected = "an AREA" if space_type == "TABLE" else "a FLOOR or AREA" if space_type in ("ROOM", "VIP_ROOM") else "a FLOOR"
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"First create a floor, then assign this {space_type} under {expected}.",
                )
            return

        if self_id is not None and parent_id == self_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A space cannot be its own parent",
            )

        parent = (
            db.query(VenueSpace)
            .filter(
                VenueSpace.id == parent_id,
                VenueSpace.restaurant_id == restaurant_id,
                VenueSpace.branch_id == branch_id,
                VenueSpace.is_deleted == False,
            )
            .first()
        )
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent space not found in this branch",
            )

        # Prevent circular references when updating an existing space
        if self_id is not None:
            curr = parent
            visited = {self_id}
            while curr is not None:
                if curr.id in visited:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Circular hierarchy detected",
                    )
                visited.add(curr.id)
                if curr.parent_id is None:
                    break
                curr = (
                    db.query(VenueSpace)
                    .filter(VenueSpace.id == curr.parent_id, VenueSpace.is_deleted == False)
                    .first()
                )

        allowed_parents: dict[str, set[str]] = {
            "AREA": {"FLOOR"},
            "OUTDOOR": {"FLOOR"},
            "LOUNGE": {"FLOOR"},
            "ROOM": {"FLOOR", "AREA", "OUTDOOR", "LOUNGE"},
            "VIP_ROOM": {"FLOOR", "AREA", "OUTDOOR", "LOUNGE"},
            "TABLE": {"AREA", "OUTDOOR", "LOUNGE"},
        }
        allowed = allowed_parents.get(space_type, set())
        if allowed and parent.space_type not in allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{space_type} cannot be placed under {parent.space_type}. Allowed parents: {', '.join(sorted(allowed))}",
            )

    def _build_space_lookup(
        self, db: Session, restaurant_id: int, branch_id: Optional[int] = None
    ) -> dict[int, VenueSpace]:
        q = db.query(VenueSpace).filter(
            VenueSpace.restaurant_id == restaurant_id,
            VenueSpace.is_deleted == False,
        )
        if branch_id is not None:
            q = q.filter(VenueSpace.branch_id == branch_id)
        return {s.id: s for s in q.all()}

    def _get_hierarchy_maps(
        self, space_map: dict[int, VenueSpace]
    ) -> tuple[dict[int, list[int]], dict[int, list[int]]]:
        children_map: dict[int, list[int]] = {sid: [] for sid in space_map}
        for s in space_map.values():
            if s.parent_id and s.parent_id in space_map:
                children_map[s.parent_id].append(s.id)

        ancestors_map: dict[int, list[int]] = {}
        for sid in space_map:
            ancs: list[int] = []
            curr_id = space_map[sid].parent_id
            seen = {sid}
            while curr_id and curr_id in space_map and curr_id not in seen:
                seen.add(curr_id)
                ancs.append(curr_id)
                curr_id = space_map[curr_id].parent_id
            ancestors_map[sid] = ancs

        descendants_map: dict[int, list[int]] = {}
        for sid in space_map:
            descs: list[int] = []
            stack = list(children_map.get(sid, []))
            seen = {sid}
            while stack:
                cid = stack.pop()
                if cid in seen:
                    continue
                seen.add(cid)
                descs.append(cid)
                stack.extend(children_map.get(cid, []))
            descendants_map[sid] = descs

        return ancestors_map, descendants_map

    def _to_space_response(
        self, space: VenueSpace, space_map: dict[int, VenueSpace] | None = None
    ) -> VenueSpaceResponse:
        parent_name = None
        breadcrumb = space.name
        if space_map:
            parts = [space.name]
            curr_id = space.parent_id
            seen = {space.id}
            while curr_id and curr_id in space_map and curr_id not in seen:
                seen.add(curr_id)
                p = space_map[curr_id]
                if parent_name is None:
                    parent_name = p.name
                parts.append(p.name)
                curr_id = p.parent_id
            parts.reverse()
            breadcrumb = " › ".join(parts)
        return VenueSpaceResponse(
            id=space.id,
            restaurant_id=space.restaurant_id,
            branch_id=space.branch_id,
            parent_id=space.parent_id,
            name=space.name,
            space_type=space.space_type,
            capacity=space.capacity,
            condition=space.condition,
            features=list(space.features or []),
            images=list(space.images or []),
            minimum_spend=float(space.minimum_spend or 0),
            description=space.description or "",
            is_active=space.is_active,
            parent_name=parent_name,
            breadcrumb=breadcrumb,
        )

    def get_spaces_tree(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        include_inactive: bool = False,
    ) -> list[VenueSpaceTreeNode]:
        restaurant_id = self._resolve_restaurant_id(user)
        effective_branch = self._validate_branch_access(db, user, restaurant_id, branch_id)
        q = db.query(VenueSpace).filter(
            VenueSpace.restaurant_id == restaurant_id,
            VenueSpace.is_deleted == False,
        )
        if effective_branch is not None:
            q = q.filter(VenueSpace.branch_id == effective_branch)
        if not include_inactive:
            q = q.filter(VenueSpace.is_active == True)

        spaces = q.order_by(VenueSpace.space_type.asc(), VenueSpace.name.asc()).all()
        space_map = {s.id: s for s in spaces}
        nodes: dict[int, VenueSpaceTreeNode] = {}
        for s in spaces:
            base = self._to_space_response(s, space_map)
            nodes[s.id] = VenueSpaceTreeNode(**base.model_dump(), children=[])

        roots: list[VenueSpaceTreeNode] = []
        for s in spaces:
            node = nodes[s.id]
            if s.parent_id and s.parent_id in nodes:
                nodes[s.parent_id].children.append(node)
            else:
                roots.append(node)
        return roots

    def create_space(
        self, db: Session, user: User, payload: VenueSpaceCreate
    ) -> VenueSpace:
        self._require_space_admin(db, user)
        restaurant_id = self._resolve_restaurant_id(user)
        effective_branch = self._validate_branch_access(
            db, user, restaurant_id, payload.branch_id
        )
        if effective_branch is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="branch_id is required",
            )
        self._validate_parent_hierarchy(
            db,
            restaurant_id,
            effective_branch,
            payload.space_type,
            payload.parent_id,
            require_parent=True,
        )

        space = VenueSpace(
            restaurant_id=restaurant_id,
            branch_id=effective_branch,
            parent_id=payload.parent_id,
            name=payload.name.strip(),
            space_type=payload.space_type,
            capacity=payload.capacity,
            condition=payload.condition,
            features=self._normalize_features(payload.features),
            images=list(payload.images or []),
            minimum_spend=Decimal(str(payload.minimum_spend)),
            description=payload.description.strip(),
            is_active=payload.is_active,
        )
        db.add(space)
        db.commit()
        db.refresh(space)
        return space

    def update_space(
        self, db: Session, user: User, space_id: int, payload: VenueSpaceUpdate
    ) -> VenueSpace:
        self._require_space_admin(db, user)
        restaurant_id = self._resolve_restaurant_id(user)
        space = (
            db.query(VenueSpace)
            .filter(
                VenueSpace.id == space_id,
                VenueSpace.restaurant_id == restaurant_id,
                VenueSpace.is_deleted == False,
            )
            .first()
        )
        if not space:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Space not found"
            )
        self._validate_branch_access(db, user, restaurant_id, space.branch_id)

        if payload.parent_id is not None or payload.space_type is not None:
            next_type = payload.space_type if payload.space_type is not None else space.space_type
            next_parent = payload.parent_id if payload.parent_id is not None else space.parent_id
            self._validate_parent_hierarchy(
                db, restaurant_id, space.branch_id, next_type, next_parent, self_id=space.id
            )
            space.space_type = next_type
            space.parent_id = next_parent
        if payload.name is not None:
            space.name = payload.name.strip()
        if payload.capacity is not None:
            space.capacity = payload.capacity
        if payload.condition is not None:
            space.condition = payload.condition.strip()
        if payload.features is not None:
            space.features = self._normalize_features(payload.features)
        if payload.images is not None:
            space.images = list(payload.images)
        if payload.minimum_spend is not None:
            space.minimum_spend = Decimal(str(payload.minimum_spend))
        if payload.description is not None:
            space.description = payload.description.strip()
        if payload.is_active is not None:
            space.is_active = payload.is_active

        db.commit()
        db.refresh(space)
        return space

    def delete_space(self, db: Session, user: User, space_id: int) -> None:
        self._require_space_admin(db, user)
        restaurant_id = self._resolve_restaurant_id(user)
        space = (
            db.query(VenueSpace)
            .filter(
                VenueSpace.id == space_id,
                VenueSpace.restaurant_id == restaurant_id,
                VenueSpace.is_deleted == False,
            )
            .first()
        )
        if not space:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Space not found"
            )
        self._validate_branch_access(db, user, restaurant_id, space.branch_id)

        active_future = (
            db.query(VenueBooking)
            .filter(
                VenueBooking.space_id == space_id,
                VenueBooking.is_deleted == False,
                VenueBooking.booking_date >= date.today(),
                VenueBooking.status.in_(ACTIVE_BOOKING_STATUSES),
            )
            .first()
        )
        if active_future:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete space with active upcoming bookings",
            )

        space.is_deleted = True
        space.is_active = False
        db.commit()

    # ----------------- Space Options (Conditions & Functions) -----------------
    def _ensure_default_options(self, db: Session, restaurant_id: int) -> None:
        seeded = False
        for opt_type, defaults in (
            ("CONDITION", DEFAULT_CONDITIONS),
            ("FUNCTION", DEFAULT_FUNCTIONS),
        ):
            has_any = (
                db.query(VenueSpaceOption.id)
                .filter(
                    VenueSpaceOption.restaurant_id == restaurant_id,
                    VenueSpaceOption.option_type == opt_type,
                )
                .first()
            )
            if not has_any:
                for name in defaults:
                    db.add(
                        VenueSpaceOption(
                            restaurant_id=restaurant_id,
                            option_type=opt_type,
                            name=name,
                            is_active=True,
                        )
                    )
                seeded = True
        if seeded:
            db.commit()

    def list_space_options(
        self, db: Session, user: User, option_type: Optional[str] = None
    ) -> list[VenueSpaceOption]:
        restaurant_id = self._resolve_restaurant_id(user)
        self._ensure_default_options(db, restaurant_id)

        q = db.query(VenueSpaceOption).filter(
            VenueSpaceOption.restaurant_id == restaurant_id,
            VenueSpaceOption.is_deleted == False,
            VenueSpaceOption.is_active == True,
        )
        if option_type:
            q = q.filter(VenueSpaceOption.option_type == option_type.upper())
        return q.order_by(VenueSpaceOption.option_type.asc(), VenueSpaceOption.name.asc()).all()

    def create_space_option(
        self, db: Session, user: User, payload: SpaceOptionCreate
    ) -> VenueSpaceOption:
        self._require_space_admin(db, user)
        restaurant_id = self._resolve_restaurant_id(user)
        self._ensure_default_options(db, restaurant_id)

        cleaned = payload.name.strip()
        existing = (
            db.query(VenueSpaceOption)
            .filter(
                VenueSpaceOption.restaurant_id == restaurant_id,
                VenueSpaceOption.option_type == payload.option_type,
                VenueSpaceOption.name.ilike(cleaned),
                VenueSpaceOption.is_deleted == False,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"{payload.option_type.title()} '{cleaned}' already exists",
            )

        opt = VenueSpaceOption(
            restaurant_id=restaurant_id,
            option_type=payload.option_type,
            name=cleaned,
            is_active=True,
        )
        db.add(opt)
        db.commit()
        db.refresh(opt)
        return opt

    def delete_space_option(self, db: Session, user: User, option_id: int) -> None:
        self._require_space_admin(db, user)
        restaurant_id = self._resolve_restaurant_id(user)
        opt = (
            db.query(VenueSpaceOption)
            .filter(
                VenueSpaceOption.id == option_id,
                VenueSpaceOption.restaurant_id == restaurant_id,
                VenueSpaceOption.is_deleted == False,
            )
            .first()
        )
        if not opt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Option not found"
            )
        opt.is_deleted = True
        opt.is_active = False
        db.commit()

    # ----------------- Overlap, Hierarchy Locking & Availability -----------------
    def _lock_and_find_overlapping_bookings(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        space_id: int,
        booking_date: date,
        start_time: time,
        end_time: time,
        exclude_booking_id: Optional[int] = None,
    ) -> list[VenueBooking]:
        """ACID-safe conflict detection using deterministic sorted row-level FOR UPDATE locks.
        Prevents concurrent double-booking across the target space, all its ancestors (parent Area/Floor),
        and all its descendants (child Areas/Rooms/Tables) with zero deadlock risk.
        """
        space_map = self._build_space_lookup(db, restaurant_id, branch_id)
        ancestors_map, descendants_map = self._get_hierarchy_maps(space_map)
        conflict_ids = sorted(
            {space_id} | set(ancestors_map.get(space_id, [])) | set(descendants_map.get(space_id, []))
        )

        # Acquire PostgreSQL row locks in ascending ID order (no-op on SQLite)
        (
            db.query(VenueSpace.id)
            .filter(VenueSpace.id.in_(conflict_ids))
            .order_by(VenueSpace.id.asc())
            .with_for_update()
            .all()
        )

        q = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(
                VenueBooking.restaurant_id == restaurant_id,
                VenueBooking.space_id.in_(conflict_ids),
                VenueBooking.booking_date == booking_date,
                VenueBooking.is_deleted == False,
                VenueBooking.status.in_(ACTIVE_BOOKING_STATUSES),
                VenueBooking.start_time < end_time,
                VenueBooking.end_time > start_time,
            )
        )
        if exclude_booking_id is not None:
            q = q.filter(VenueBooking.id != exclude_booking_id)
        return q.order_by(VenueBooking.start_time.asc()).all()

    def get_availability(
        self,
        db: Session,
        user: User,
        booking_date: date,
        start_time: Optional[time] = None,
        end_time: Optional[time] = None,
        branch_id: Optional[int] = None,
        space_type: Optional[str] = None,
        condition: Optional[str] = None,
        min_capacity: Optional[int] = None,
        feature: Optional[str] = None,
    ) -> list[SpaceAvailabilityResponse]:
        if (start_time is not None and end_time is None) or (
            end_time is not None and start_time is None
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Both start_time and end_time must be provided together",
            )
        if start_time is not None and end_time is not None and end_time <= start_time:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="end_time must be after start_time",
            )

        restaurant_id = self._resolve_restaurant_id(user)
        spaces = self.list_spaces(
            db,
            user,
            branch_id=branch_id,
            space_type=space_type,
            condition=condition,
            min_capacity=min_capacity,
            feature=feature,
            include_inactive=False,
        )
        if not spaces:
            return []

        all_space_map = self._build_space_lookup(db, restaurant_id, branch_id)
        ancestors_map, descendants_map = self._get_hierarchy_maps(all_space_map)
        all_space_ids = list(all_space_map.keys())
        day_bookings = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(
                VenueBooking.restaurant_id == restaurant_id,
                VenueBooking.space_id.in_(all_space_ids),
                VenueBooking.booking_date == booking_date,
                VenueBooking.is_deleted == False,
                VenueBooking.status.in_(ACTIVE_BOOKING_STATUSES),
            )
            .order_by(VenueBooking.start_time.asc())
            .all()
        )

        by_space: dict[int, list[VenueBooking]] = {sid: [] for sid in all_space_ids}
        for b in day_bookings:
            if start_time is not None and end_time is not None:
                if b.start_time < end_time and b.end_time > start_time:
                    by_space[b.space_id].append(b)
            else:
                by_space[b.space_id].append(b)

        results: list[SpaceAvailabilityResponse] = []
        for s in spaces:
            conflict_ids = (
                {s.id} | set(ancestors_map.get(s.id, [])) | set(descendants_map.get(s.id, []))
            )
            conflicts: list[VenueBooking] = []
            for cid in conflict_ids:
                conflicts.extend(by_space.get(cid, []))
            conflicts.sort(key=lambda b: b.start_time)
            results.append(
                SpaceAvailabilityResponse(
                    space=self._to_space_response(s, all_space_map),
                    is_available=len(conflicts) == 0,
                    conflicting_bookings=[
                        self._to_booking_response(c) for c in conflicts
                    ],
                )
            )
        return results

    # ----------------- Bookings -----------------
    def list_bookings(
        self,
        db: Session,
        user: User,
        branch_id: Optional[int] = None,
        space_id: Optional[int] = None,
        booking_date: Optional[date] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        status_filter: Optional[str] = None,
        search: Optional[str] = None,
        skip: int = 0,
        limit: Optional[int] = None,
    ) -> list[VenueBookingResponse] | tuple[int, list[VenueBookingResponse]]:
        restaurant_id = self._resolve_restaurant_id(user)
        effective_branch = self._validate_branch_access(db, user, restaurant_id, branch_id)

        q = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(
                VenueBooking.restaurant_id == restaurant_id,
                VenueBooking.is_deleted == False,
            )
        )
        if effective_branch is not None:
            q = q.filter(VenueBooking.branch_id == effective_branch)
        if space_id is not None:
            q = q.filter(VenueBooking.space_id == space_id)
        if booking_date is not None:
            q = q.filter(VenueBooking.booking_date == booking_date)
        if start_date is not None:
            q = q.filter(VenueBooking.booking_date >= start_date)
        if end_date is not None:
            q = q.filter(VenueBooking.booking_date <= end_date)
        if status_filter:
            q = q.filter(VenueBooking.status == status_filter.upper())
        if search:
            pattern = f"%{search.strip()}%"
            q = q.filter(
                (VenueBooking.customer_name.ilike(pattern))
                | (VenueBooking.customer_phone.ilike(pattern))
                | (VenueBooking.booking_code.ilike(pattern))
            )

        ordered = q.order_by(
            VenueBooking.booking_date.asc(), VenueBooking.start_time.asc(), VenueBooking.id.asc()
        )
        if limit is not None:
            total = ordered.count()
            rows = ordered.offset(skip).limit(limit).all()
            return total, [self._to_booking_response(r) for r in rows]
        rows = ordered.all()
        return [self._to_booking_response(r) for r in rows]

    def _sync_advance_finance_entry(
        self,
        db: Session,
        restaurant_id: int,
        booking: VenueBooking,
        user_id: int,
    ) -> None:
        existing = (
            db.query(FinanceEntry)
            .filter(
                FinanceEntry.restaurant_id == restaurant_id,
                FinanceEntry.source_type == "BOOKING_ADVANCE",
                FinanceEntry.source_id == booking.id,
                FinanceEntry.is_deleted == False,
            )
            .first()
        )

        if booking.advance_paid > Decimal("0.00"):
            method = booking.advance_payment_method or "CASH"
            if existing:
                existing.amount = booking.advance_paid
                existing.amount_paid = booking.advance_paid
                existing.payment_method = method
                existing.settled_method = method
                existing.payment_status = "PAID"
                existing.title = (
                    f"Booking advance ({booking.booking_code}) - {booking.customer_name}"
                )
            else:
                cat = FinanceService().get_or_create_category(
                    db, restaurant_id, "Booking Advances", "INCOME"
                )
                entry = FinanceEntry(
                    restaurant_id=restaurant_id,
                    branch_id=booking.branch_id,
                    category_id=cat.id,
                    entry_type="INCOME",
                    amount=booking.advance_paid,
                    title=(
                        f"Booking advance ({booking.booking_code}) - {booking.customer_name}"
                    ),
                    entry_date=date.today(),
                    payment_method=method,
                    payment_status="PAID",
                    amount_paid=booking.advance_paid,
                    settled_method=method,
                    source_type="BOOKING_ADVANCE",
                    source_id=booking.id,
                    created_by_id=user_id,
                )
                db.add(entry)
        elif existing:
            existing.is_deleted = True

    def create_booking(
        self, db: Session, user: User, payload: VenueBookingCreate
    ) -> VenueBookingResponse:
        restaurant_id = self._resolve_restaurant_id(user)
        effective_branch = self._validate_branch_access(
            db, user, restaurant_id, payload.branch_id
        )
        if effective_branch is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="branch_id is required",
            )
        if payload.end_time <= payload.start_time:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="end_time must be after start_time",
            )

        space = (
            db.query(VenueSpace)
            .filter(
                VenueSpace.id == payload.space_id,
                VenueSpace.restaurant_id == restaurant_id,
                VenueSpace.branch_id == effective_branch,
                VenueSpace.is_deleted == False,
            )
            .first()
        )
        if not space:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Space not found"
            )
        if not space.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Space is currently inactive",
            )
        if payload.guest_count > space.capacity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Guest count exceeds space capacity ({space.capacity})",
            )

        conflicts = self._lock_and_find_overlapping_bookings(
            db,
            restaurant_id,
            effective_branch,
            space.id,
            payload.booking_date,
            payload.start_time,
            payload.end_time,
        )
        if conflicts:
            c = conflicts[0]
            c_name = c.space.name if c.space else "Space"
            c_type = c.space.space_type if c.space else ""
            if c.space_id == space.id:
                msg = (
                    f"{c_name} is already booked ({c.booking_code}) from "
                    f"{c.start_time.strftime('%H:%M')} to {c.end_time.strftime('%H:%M')}"
                )
            else:
                msg = (
                    f"Cannot book {space.name}: linked {c_type} '{c_name}' is already booked "
                    f"({c.booking_code}) from {c.start_time.strftime('%H:%M')} to {c.end_time.strftime('%H:%M')}"
                )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=msg,
            )

        advance = Decimal(str(payload.advance_paid))
        booking = VenueBooking(
            booking_code=f"BK-{uuid.uuid4().hex[:6].upper()}",
            restaurant_id=restaurant_id,
            branch_id=effective_branch,
            space_id=space.id,
            customer_id=payload.customer_id,
            customer_name=payload.customer_name.strip(),
            customer_phone=payload.customer_phone.strip(),
            guest_count=payload.guest_count,
            booking_date=payload.booking_date,
            start_time=payload.start_time,
            end_time=payload.end_time,
            status="CONFIRMED",
            advance_paid=advance,
            advance_payment_method=(
                payload.advance_payment_method if advance > Decimal("0.00") else None
            ),
            notes=payload.notes.strip(),
            created_by_id=user.id,
        )
        db.add(booking)
        db.flush()

        if advance > Decimal("0.00"):
            self._sync_advance_finance_entry(db, restaurant_id, booking, user.id)

        db.commit()

        reloaded = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(VenueBooking.id == booking.id)
            .first()
        )
        return self._to_booking_response(reloaded)

    def update_booking(
        self, db: Session, user: User, booking_id: int, payload: VenueBookingUpdate
    ) -> VenueBookingResponse:
        restaurant_id = self._resolve_restaurant_id(user)
        booking = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(
                VenueBooking.id == booking_id,
                VenueBooking.restaurant_id == restaurant_id,
                VenueBooking.is_deleted == False,
            )
            .first()
        )
        if not booking:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found"
            )
        self._validate_branch_access(db, user, restaurant_id, booking.branch_id)

        new_space_id = payload.space_id or booking.space_id
        new_date = payload.booking_date or booking.booking_date
        new_start = payload.start_time or booking.start_time
        new_end = payload.end_time or booking.end_time
        new_status = payload.status or booking.status
        new_guests = payload.guest_count if payload.guest_count is not None else booking.guest_count

        if new_end <= new_start:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="end_time must be after start_time",
            )

        space = (
            db.query(VenueSpace)
            .filter(
                VenueSpace.id == new_space_id,
                VenueSpace.restaurant_id == restaurant_id,
                VenueSpace.branch_id == booking.branch_id,
                VenueSpace.is_deleted == False,
            )
            .first()
        )
        if not space:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Space not found"
            )
        if new_guests > space.capacity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Guest count exceeds space capacity ({space.capacity})",
            )

        if new_status in ACTIVE_BOOKING_STATUSES:
            conflicts = self._lock_and_find_overlapping_bookings(
                db,
                restaurant_id,
                booking.branch_id,
                new_space_id,
                new_date,
                new_start,
                new_end,
                exclude_booking_id=booking.id,
            )
            if conflicts:
                c = conflicts[0]
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Space already booked ({c.booking_code}) from "
                        f"{c.start_time.strftime('%H:%M')} to {c.end_time.strftime('%H:%M')}"
                    ),
                )

        booking.space_id = new_space_id
        booking.booking_date = new_date
        booking.start_time = new_start
        booking.end_time = new_end
        booking.status = new_status
        booking.guest_count = new_guests

        if payload.customer_name is not None:
            booking.customer_name = payload.customer_name.strip()
        if payload.customer_phone is not None:
            booking.customer_phone = payload.customer_phone.strip()
        if payload.notes is not None:
            booking.notes = payload.notes.strip()

        advance_changed = False
        if payload.advance_paid is not None:
            booking.advance_paid = Decimal(str(payload.advance_paid))
            advance_changed = True
        if payload.advance_payment_method is not None:
            booking.advance_payment_method = payload.advance_payment_method
            advance_changed = True
        if booking.advance_paid > Decimal("0.00") and not booking.advance_payment_method:
            booking.advance_payment_method = "CASH"
        if booking.advance_paid == Decimal("0.00"):
            booking.advance_payment_method = None

        if advance_changed:
            self._sync_advance_finance_entry(db, restaurant_id, booking, user.id)

        db.commit()
        reloaded = (
            db.query(VenueBooking)
            .options(joinedload(VenueBooking.space), joinedload(VenueBooking.created_by))
            .filter(VenueBooking.id == booking.id)
            .first()
        )
        return self._to_booking_response(reloaded)
