from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.operations import PicketSchedule
from app.schemas.picket import (
    DAY_ORDER,
    PYTHON_WEEKDAY_TO_DAY,
    PicketCreate,
    PicketResponse,
    PicketTodayResponse,
    PicketUpdate,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/pickets", tags=["Pickets"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


def _sort_pickets(items: list[PicketSchedule]) -> list[PicketSchedule]:
    shift_order = {"sekolah": 0, "libur": 1}
    return sorted(
        items,
        key=lambda item: (
            DAY_ORDER.get(item.day_of_week, 99),
            shift_order.get(item.shift_type, 99),
            item.id,
        ),
    )


@router.get("", response_model=list[PicketResponse])
def list_pickets(
    shift_type: str | None = Query(default=None),
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[PicketResponse]:
    stmt = select(PicketSchedule)

    if not include_inactive:
        stmt = stmt.where(PicketSchedule.is_active.is_(True))

    if shift_type is not None and shift_type.strip() != "":
        normalized_shift = shift_type.strip().lower()
        if normalized_shift not in ("sekolah", "libur"):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Parameter shift_type harus bernilai 'sekolah' atau 'libur'.",
            )
        stmt = stmt.where(PicketSchedule.shift_type == normalized_shift)

    pickets = _sort_pickets(list(db.scalars(stmt).all()))
    return [PicketResponse.model_validate(item) for item in pickets]


@router.get("/today", response_model=PicketTodayResponse)
def get_today_pickets(
    db: Session = Depends(get_db),
) -> PicketTodayResponse:
    now_wib = _now_wib()
    today_date = now_wib.date()
    today_name = PYTHON_WEEKDAY_TO_DAY[now_wib.weekday()]

    stmt = select(PicketSchedule).where(
        PicketSchedule.day_of_week == today_name,
        PicketSchedule.is_active.is_(True),
    )
    today_items = _sort_pickets(list(db.scalars(stmt).all()))

    sekolah_items = [
        PicketResponse.model_validate(item)
        for item in today_items
        if item.shift_type == "sekolah"
    ]
    libur_items = [
        PicketResponse.model_validate(item)
        for item in today_items
        if item.shift_type == "libur"
    ]

    return PicketTodayResponse(
        date_wib=today_date,
        day_of_week=today_name,
        sekolah=sekolah_items,
        libur=libur_items,
        total=len(today_items),
    )


@router.post("", response_model=PicketResponse, status_code=status.HTTP_201_CREATED)
def create_picket(
    payload: PicketCreate,
    db: Session = Depends(get_db),
) -> PicketResponse:
    picket = PicketSchedule(
        day_of_week=payload.day_of_week,
        pic_name=payload.pic_name,
        shift_type=payload.shift_type,
        is_active=payload.is_active,
    )
    db.add(picket)
    db.commit()
    db.refresh(picket)
    return PicketResponse.model_validate(picket)


@router.patch("/{picket_id}", response_model=PicketResponse)
def update_picket(
    picket_id: int,
    payload: PicketUpdate,
    db: Session = Depends(get_db),
) -> PicketResponse:
    picket = db.get(PicketSchedule, picket_id)
    if picket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Jadwal piket dengan ID {picket_id} tidak ditemukan.",
        )

    if payload.day_of_week is not None:
        picket.day_of_week = payload.day_of_week
    if payload.pic_name is not None:
        picket.pic_name = payload.pic_name
    if payload.shift_type is not None:
        picket.shift_type = payload.shift_type
    if payload.is_active is not None:
        picket.is_active = payload.is_active

    db.commit()
    db.refresh(picket)
    return PicketResponse.model_validate(picket)


@router.delete("/{picket_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_picket(
    picket_id: int,
    db: Session = Depends(get_db),
) -> Response:
    picket = db.get(PicketSchedule, picket_id)
    if picket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Jadwal piket dengan ID {picket_id} tidak ditemukan.",
        )

    db.delete(picket)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
