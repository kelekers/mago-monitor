from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app.models.biopond import Batch, BiopondBox, FeedingLog
from app.schemas.batch import (
    BatchBoxInfo,
    BatchCreate,
    BatchResponse,
    BatchStatus,
    BatchUpdate,
    FeedingListResponse,
    FeedingLogCreate,
    FeedingLogResponse,
)
from app.services.batch_service import (
    calculate_batch_cycle,
    predict_feeding_schedule,
    summarize_feedings,
    today_wib,
)

router = APIRouter(tags=["Batches & Feedings"])


def _to_batch_response(batch: Batch) -> BatchResponse:
    cycle = calculate_batch_cycle(batch.start_date)
    feed_summary = summarize_feedings(batch.feeding_logs)
    prediction = predict_feeding_schedule(
        start_date=batch.start_date,
        initial_larvae_gram=batch.initial_larvae_gram,
        logs=batch.feeding_logs,
    )
    return BatchResponse(
        id=batch.id,
        box_id=batch.box_id,
        box=BatchBoxInfo.model_validate(batch.box),
        start_date=batch.start_date,
        initial_larvae_gram=batch.initial_larvae_gram,
        status=batch.status,  # type: ignore[arg-type]
        harvest_date=batch.harvest_date,
        age_days=cycle.age_days,
        phase=cycle.phase,
        total_feed_gram=feed_summary.total_feed_gram,
        today_feed_gram=feed_summary.today_feed_gram,
        last_feed_gram=feed_summary.last_feed_gram,
        last_fed_at=feed_summary.last_fed_at,
        feed_count=feed_summary.feed_count,
        prediction=prediction,
    )


@router.get("/batches", response_model=list[BatchResponse])
def list_batches(
    batch_status: BatchStatus | None = Query(default="active", alias="status"),
    db: Session = Depends(get_db),
) -> list[BatchResponse]:
    stmt = (
        select(Batch)
        .options(joinedload(Batch.box), selectinload(Batch.feeding_logs))
        .order_by(Batch.start_date.asc(), Batch.id.asc())
    )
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
            detail=f"Boks '{box.name}' sedang tidak aktif.",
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
            detail=f"Boks '{box.name}' sudah memiliki siklus aktif.",
        )

    batch = Batch(
        box_id=payload.box_id,
        start_date=payload.start_date or today_wib(),
        initial_larvae_gram=round(payload.initial_larvae_gram, 1),
        status="active",
    )
    db.add(batch)
    db.commit()

    created = db.scalar(
        select(Batch)
        .options(joinedload(Batch.box), selectinload(Batch.feeding_logs))
        .where(Batch.id == batch.id)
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
        select(Batch)
        .options(joinedload(Batch.box), selectinload(Batch.feeding_logs))
        .where(Batch.id == batch_id)
    )
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Siklus dengan ID {batch_id} tidak ditemukan.",
        )

    if payload.status is not None:
        batch.status = payload.status
        if (
            payload.status == "harvested"
            and payload.harvest_date is None
            and batch.harvest_date is None
        ):
            batch.harvest_date = today_wib()
    if payload.harvest_date is not None:
        batch.harvest_date = payload.harvest_date
    if payload.initial_larvae_gram is not None:
        batch.initial_larvae_gram = round(payload.initial_larvae_gram, 1)

    db.commit()
    db.refresh(batch)
    return _to_batch_response(batch)


@router.get("/batches/{batch_id}/feedings", response_model=FeedingListResponse)
def list_batch_feedings(
    batch_id: int,
    db: Session = Depends(get_db),
) -> FeedingListResponse:
    batch = db.scalar(
        select(Batch)
        .options(selectinload(Batch.feeding_logs))
        .where(Batch.id == batch_id)
    )
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Siklus dengan ID {batch_id} tidak ditemukan.",
        )

    feed_summary = summarize_feedings(batch.feeding_logs)
    return FeedingListResponse(
        batch_id=batch.id,
        total_feed_gram=feed_summary.total_feed_gram,
        today_feed_gram=feed_summary.today_feed_gram,
        items=[FeedingLogResponse.model_validate(item) for item in batch.feeding_logs],
    )


@router.post(
    "/batches/{batch_id}/feedings",
    response_model=FeedingLogResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_batch_feeding(
    batch_id: int,
    payload: FeedingLogCreate,
    db: Session = Depends(get_db),
) -> FeedingLogResponse:
    batch = db.get(Batch, batch_id)
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Siklus dengan ID {batch_id} tidak ditemukan.",
        )

    if batch.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Siklus ini sudah selesai.",
        )

    entry = FeedingLog(
        batch_id=batch.id,
        feed_date=payload.feed_date or today_wib(),
        amount_gram=round(payload.amount_gram, 1),
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return FeedingLogResponse.model_validate(entry)


@router.delete(
    "/batches/{batch_id}/feedings/{feeding_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_batch_feeding(
    batch_id: int,
    feeding_id: int,
    db: Session = Depends(get_db),
) -> Response:
    entry = db.scalar(
        select(FeedingLog).where(
            FeedingLog.id == feeding_id,
            FeedingLog.batch_id == batch_id,
        )
    )
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Catatan pakan tidak ditemukan.",
        )

    db.delete(entry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
