from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.route_guards import require_finance_manage
from app.models.user import User
from app.schemas.common import APIResponse, PaginatedData
from app.schemas.finance import (
    FinanceCategoryCreate,
    FinanceCategoryResponse,
    FinanceEntryCreate,
    FinanceEntryResponse,
    FinanceEntryUpdate,
    FinanceSettleRequest,
    ProfitReportResponse,
)
from app.services.finance_service import FinanceService

router = APIRouter()
service = FinanceService()


@router.get("/categories", response_model=APIResponse[list[FinanceCategoryResponse]])
def list_finance_categories(
    entryType: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.list_categories(db, current_user, entry_type=entryType),
        message="Finance categories retrieved",
    )


@router.post(
    "/categories",
    response_model=APIResponse[FinanceCategoryResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_finance_category(
    payload: FinanceCategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.create_category(db, current_user, payload),
        message="Finance category created",
    )


@router.delete("/categories/{category_id}", response_model=APIResponse[dict])
def delete_finance_category(
    category_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    service.delete_category(db, current_user, category_id)
    return APIResponse(data={"deleted": True}, message="Finance category deleted")


@router.get("/entries", response_model=APIResponse[list[FinanceEntryResponse] | PaginatedData[FinanceEntryResponse]])
def list_finance_entries(
    branchId: Optional[int] = Query(default=None, gt=0),
    entryType: Optional[str] = Query(default=None),
    categoryId: Optional[int] = Query(default=None, gt=0),
    paymentStatus: Optional[str] = Query(default=None),
    dateFrom: Optional[date] = Query(default=None),
    dateTo: Optional[date] = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    result = service.list_entries(
        db,
        current_user,
        branch_id=branchId,
        entry_type=entryType,
        category_id=categoryId,
        payment_status=paymentStatus,
        date_from=dateFrom,
        date_to=dateTo,
        skip=skip,
        limit=limit,
    )
    if limit is not None:
        total, items = result
        return APIResponse(
            data=PaginatedData(items=items, total=total, skip=skip, limit=limit),
            message="Finance entries retrieved",
        )
    return APIResponse(data=result, message="Finance entries retrieved")


@router.post(
    "/entries",
    response_model=APIResponse[FinanceEntryResponse],
    status_code=status.HTTP_201_CREATED,
)
def create_finance_entry(
    payload: FinanceEntryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.create_entry(db, current_user, payload),
        message="Finance entry recorded",
    )


@router.patch("/entries/{entry_id}", response_model=APIResponse[FinanceEntryResponse])
def update_finance_entry(
    entry_id: int,
    payload: FinanceEntryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.update_entry(db, current_user, entry_id, payload),
        message="Finance entry updated",
    )


@router.post("/entries/{entry_id}/settle", response_model=APIResponse[FinanceEntryResponse])
def settle_finance_entry(
    entry_id: int,
    payload: FinanceSettleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.settle_entry(db, current_user, entry_id, payload),
        message="Finance entry marked as paid/cleared",
    )


@router.delete("/entries/{entry_id}", response_model=APIResponse[dict])
def delete_finance_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    service.delete_entry(db, current_user, entry_id)
    return APIResponse(data={"deleted": True}, message="Finance entry deleted")


@router.get("/profit-report", response_model=APIResponse[ProfitReportResponse])
def get_profit_report(
    branchId: Optional[int] = Query(default=None, gt=0),
    dateFrom: Optional[date] = Query(default=None),
    dateTo: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_finance_manage),
):
    return APIResponse(
        data=service.get_profit_report(
            db,
            current_user,
            branch_id=branchId,
            date_from=dateFrom,
            date_to=dateTo,
        ),
        message="Profit & loss report generated",
    )
