from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.biopond import Batch, BiopondBox
from app.models.operations import HarvestRoastLog
from app.schemas.batch import (
    BatchBoxInfo,
    BatchCreate,
    BatchResponse,
    BatchStatus,
    BatchUpdate,
    ReminderItem,
)
from app.services.batch_service import build_active_reminders, calculate_batch_cycle

router = APIRouter(tags=["Batches & Reminders"])


def _to_batch_response(batch: Batch) -> BatchResponse:
    cycle = calculate_batch_cycle(batch.start_date)
    return BatchResponse(
        id=batch.id,
        box_id=batch.box_id,
        box=BatchBoxInfo.model_validate(batch.box),
        start_date=batch.start_date,
        egg_gram=batch.egg_gram,
        status=batch.status,  # type: ignore[arg-type]
        harvest_date=batch.harvest_date,
        notes=batch.notes,
        age_days=cycle.age_days,
        phase=cycle.phase,
        reminder_text=cycle.reminder_text,
    )


@router.get("/batches", response_model=list[BatchResponse])
def list_batches(
    batch_status: BatchStatus | None = Query(default="active", alias="status"),
    db: Session = Depends(get_db),
) -> list[BatchResponse]:
    stmt = select(Batch).options(joinedload(Batch.box)).order_by(Batch.start_date.asc(), Batch.id.asc())
    if batch_status is not None:
        stmt = stmt.where(Batch.status == batch_status)

    batches = list(db.scalars(stmt).all())
    return [_to_batch_response(batch) for batch in batches]


@router.post("/batches", response_model=BatchResponse, status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: BatchCreate,
    db: Session = Depends(get_db),
) -> BatchResponse:
    box = db.get(BiopondBox, payload.box_id)
    if box is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Boks dengan ID {payload.box_id} tidak ditemukan.",
        )

    if not box.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Boks '{box.code}' sedang tidak aktif sehingga tidak dapat memulai batch baru.",
        )

    existing_active = db.scalar(
        select(Batch).where(
            Batch.box_id == payload.box_id,
            Batch.status == "active",
        )
    )
    if existing_active is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Boks '{box.code}' sudah memiliki batch aktif (ID {existing_active.id}).",
        )

    batch = Batch(
        box_id=payload.box_id,
        start_date=payload.start_date or date.today(),
        egg_gram=payload.egg_gram,
        status="active",
        notes=payload.notes,
    )
    db.add(batch)
    db.commit()

    created = db.scalar(
        select(Batch).options(joinedload(Batch.box)).where(Batch.id == batch.id)
    )
    assert created is not None
    return _to_batch_response(created)


@router.patch("/batches/{batch_id}", response_model=BatchResponse)
def update_batch(
    batch_id: int,
    payload: BatchUpdate,
    db: Session = Depends(get_db),
) -> BatchResponse:
    batch = db.scalar(
        select(Batch).options(joinedload(Batch.box)).where(Batch.id == batch_id)
    )
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Batch dengan ID {batch_id} tidak ditemukan.",
        )

    if payload.status is not None:
        batch.status = payload.status
        if payload.status == "harvested" and payload.harvest_date is None and batch.harvest_date is None:
            batch.harvest_date = date.today()
    if payload.harvest_date is not None:
        batch.harvest_date = payload.harvest_date
    if payload.notes is not None:
        batch.notes = payload.notes

    db.commit()
    db.refresh(batch)
    return _to_batch_response(batch)


@router.get("/reminders", response_model=list[ReminderItem])
def get_reminders(
    db: Session = Depends(get_db),
) -> list[ReminderItem]:
    today_wib = datetime.now(timezone(timedelta(hours=7))).date()
    stmt = (
        select(Batch)
        .options(joinedload(Batch.box))
        .where(Batch.status == "active")
    )
    active_batches = list(db.scalars(stmt).all())

    kasgot_stmt = (
        select(HarvestRoastLog)
        .options(joinedload(HarvestRoastLog.batch).joinedload(Batch.box))
        .where(
            HarvestRoastLog.kasgot_ready_date.is_not(None),
            HarvestRoastLog.kasgot_ready_date >= today_wib,
        )
        .order_by(HarvestRoastLog.kasgot_ready_date.asc(), HarvestRoastLog.id.asc())
    )
    kasgot_logs = list(db.scalars(kasgot_stmt).all())

    return build_active_reminders(active_batches, today=today_wib, kasgot_logs=kasgot_logs)
