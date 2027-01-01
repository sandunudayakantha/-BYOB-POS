from datetime import date, time
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.route_guards import require_booking_access
from app.models.user import User
from app.schemas.booking import (
    SpaceAvailabilityResponse,
    SpaceOptionCreate,
    SpaceOptionResponse,
    VenueBookingCreate,
    VenueBookingResponse,
    VenueBookingUpdate,
    VenueSpaceCreate,
    VenueSpaceResponse,
    VenueSpaceTreeNode,
    VenueSpaceUpdate,
)
from app.schemas.common import APIResponse, PaginatedData
from app.services.booking_service import BookingService

router = APIRouter()
service = BookingService()


# ----------------- Spaces (Floors & VIP Rooms) -----------------
@router.get("/spaces/tree", response_model=APIResponse[list[VenueSpaceTreeNode]])
def get_spaces_tree(
    branchId: Optional[int] = Query(default=None, gt=0),
    includeInactive: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    tree = service.get_spaces_tree(
        db, current_user, branch_id=branchId, include_inactive=includeInactive
    )
    return APIResponse(data=tree, message="Venue space hierarchy retrieved")


@router.get("/spaces", response_model=APIResponse[list[VenueSpaceResponse]])
def list_spaces(
    branchId: Optional[int] = Query(default=None, gt=0),
    spaceType: Optional[str] = Query(default=None),
    condition: Optional[str] = Query(default=None),
    minCapacity: Optional[int] = Query(default=None, ge=1),
    feature: Optional[str] = Query(default=None),
    includeInactive: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    spaces = service.list_spaces(
        db,
        current_user,
        branch_id=branchId,
        space_type=spaceType,
        condition=condition,
        min_capacity=minCapacity,
        feature=feature,
        include_inactive=includeInactive,
    )
    rest_id = service._resolve_restaurant_id(current_user)
    space_map = service._build_space_lookup(db, rest_id, branchId)
    return APIResponse(
        data=[service._to_space_response(s, space_map) for s in spaces],
        message="Venue spaces retrieved",
    )


@router.post(
    "/spaces",
    response_model=APIResponse[VenueSpaceResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_space(
    payload: VenueSpaceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    space = service.create_space(db, current_user, payload)
    return APIResponse(
        data=VenueSpaceResponse.model_validate(space),
        message="Venue space created",
    )


@router.patch("/spaces/{space_id}", response_model=APIResponse[VenueSpaceResponse])
def update_space(
    space_id: int,
    payload: VenueSpaceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    space = service.update_space(db, current_user, space_id, payload)
    return APIResponse(
        data=VenueSpaceResponse.model_validate(space),
        message="Venue space updated",
    )


@router.delete("/spaces/{space_id}", response_model=APIResponse[dict])
def delete_space(
    space_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    service.delete_space(db, current_user, space_id)
    return APIResponse(data={"id": space_id}, message="Venue space deleted")


# ----------------- Space Options (Conditions & Functions) -----------------
@router.get("/options", response_model=APIResponse[list[SpaceOptionResponse]])
def list_space_options(
    optionType: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    options = service.list_space_options(db, current_user, option_type=optionType)
    return APIResponse(
        data=[SpaceOptionResponse.model_validate(o) for o in options],
        message="Space options retrieved",
    )


@router.post(
    "/options",
    response_model=APIResponse[SpaceOptionResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_space_option(
    payload: SpaceOptionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    opt = service.create_space_option(db, current_user, payload)
    return APIResponse(
        data=SpaceOptionResponse.model_validate(opt),
        message="Space option created",
    )


@router.delete("/options/{option_id}", response_model=APIResponse[dict])
def delete_space_option(
    option_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    service.delete_space_option(db, current_user, option_id)
    return APIResponse(data={"id": option_id}, message="Space option deleted")


# ----------------- Availability -----------------
@router.get("/availability", response_model=APIResponse[list[SpaceAvailabilityResponse]])
def get_availability(
    bookingDate: date = Query(...),
    startTime: Optional[time] = Query(default=None),
    endTime: Optional[time] = Query(default=None),
    branchId: Optional[int] = Query(default=None, gt=0),
    spaceType: Optional[str] = Query(default=None),
    condition: Optional[str] = Query(default=None),
    minCapacity: Optional[int] = Query(default=None, ge=1),
    feature: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    availability = service.get_availability(
        db,
        current_user,
        booking_date=bookingDate,
        start_time=startTime,
        end_time=endTime,
        branch_id=branchId,
        space_type=spaceType,
        condition=condition,
        min_capacity=minCapacity,
        feature=feature,
    )
    return APIResponse(data=availability, message="Space availability retrieved")


# ----------------- Bookings -----------------
@router.get("", response_model=APIResponse[list[VenueBookingResponse] | PaginatedData[VenueBookingResponse]])
def list_bookings(
    branchId: Optional[int] = Query(default=None, gt=0),
    spaceId: Optional[int] = Query(default=None, gt=0),
    bookingDate: Optional[date] = Query(default=None),
    startDate: Optional[date] = Query(default=None),
    endDate: Optional[date] = Query(default=None),
    statusFilter: Optional[str] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    result = service.list_bookings(
        db,
        current_user,
        branch_id=branchId,
        space_id=spaceId,
        booking_date=bookingDate,
        start_date=startDate,
        end_date=endDate,
        status_filter=statusFilter,
        search=search,
        skip=skip,
        limit=limit,
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Bookings retrieved",
        )
    return APIResponse(data=result, message="Bookings retrieved")


@router.post(
    "",
    response_model=APIResponse[VenueBookingResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_booking(
    payload: VenueBookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    booking = service.create_booking(db, current_user, payload)
    return APIResponse(data=booking, message="Booking created")


@router.patch("/{booking_id}", response_model=APIResponse[VenueBookingResponse])
def update_booking(
    booking_id: int,
    payload: VenueBookingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_booking_access),
):
    booking = service.update_booking(db, current_user, booking_id, payload)
    return APIResponse(data=booking, message="Booking updated")
