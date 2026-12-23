from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app.models.biopond import Batch, HarvestLog
from app.schemas.harvest import (
    HarvestCreate,
    HarvestListResponse,
    HarvestResponse,
    HarvestSummary,
)
from app.services.batch_service import today_wib

router = APIRouter(prefix="/harvests", tags=["Harvests"])


def _to_harvest_response(log: HarvestLog) -> HarvestResponse:
    batch = log.batch
    cycle_days = max(1, (log.harvest_date - batch.start_date).days + 1)
    total_feed = round(sum(f.amount_gram for f in batch.feeding_logs), 1)
    return HarvestResponse(
        id=log.id,
        batch_id=log.batch_id,
        box_id=batch.box.id,
        box_name=batch.box.name,
        harvest_date=log.harvest_date,
        cycle_days=cycle_days,
        initial_larvae_gram=batch.initial_larvae_gram,
        total_feed_gram=total_feed,
        maggot_kg=round(log.maggot_kg, 2),
        kasgot_kg=round(log.kasgot_kg, 2),
        created_at=log.created_at,
    )


@router.get("", response_model=HarvestListResponse)
def list_harvests(
    db: Session = Depends(get_db),
) -> HarvestListResponse:
    stmt = (
        select(HarvestLog)
        .options(
            joinedload(HarvestLog.batch).joinedload(Batch.box),
            joinedload(HarvestLog.batch).selectinload(Batch.feeding_logs),
        )
        .order_by(HarvestLog.harvest_date.desc(), HarvestLog.id.desc())
    )
    logs = list(db.scalars(stmt).all())
    items = [_to_harvest_response(item) for item in logs]
    summary = HarvestSummary(
        total_maggot_kg=round(sum(item.maggot_kg for item in logs), 2),
        total_kasgot_kg=round(sum(item.kasgot_kg for item in logs), 2),
        total_count=len(logs),
    )
    return HarvestListResponse(items=items, summary=summary)


@router.post("", response_model=HarvestResponse, status_code=status.HTTP_201_CREATED)
def create_harvest(
    payload: HarvestCreate,
    db: Session = Depends(get_db),
) -> HarvestResponse:
    batch = db.scalar(
        select(Batch)
        .options(joinedload(Batch.box), selectinload(Batch.feeding_logs))
        .where(Batch.id == payload.batch_id)
    )
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Siklus boks tidak ditemukan.",
        )

    h_date = payload.harvest_date or today_wib()
    log = HarvestLog(
        batch_id=batch.id,
        harvest_date=h_date,
        maggot_kg=round(payload.maggot_kg, 2),
        kasgot_kg=round(payload.kasgot_kg, 2),
    )
    db.add(log)

    # Automatically mark the cycle harvested so the box becomes empty for a new cycle
    if batch.status == "active":
        batch.status = "harvested"
        batch.harvest_date = h_date

    db.commit()

    created = db.scalar(
        select(HarvestLog)
        .options(
            joinedload(HarvestLog.batch).joinedload(Batch.box),
            joinedload(HarvestLog.batch).selectinload(Batch.feeding_logs),
        )
        .where(HarvestLog.id == log.id)
    )
    assert created is not None
    return _to_harvest_response(created)


@router.delete("/{harvest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_harvest(
    harvest_id: int,
    db: Session = Depends(get_db),
) -> Response:
    log = db.get(HarvestLog, harvest_id)
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Catatan panen tidak ditemukan.",
        )

    db.delete(log)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
