from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models.biopond import Batch
from app.models.operations import HarvestRoastLog
from app.schemas.harvest import (
    HarvestCreate,
    HarvestListResponse,
    HarvestResponse,
    HarvestSummary,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/harvests", tags=["Harvest & Roaster"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


def _compute_shrinkage_pct(roasted_input_kg: float, dry_maggot_kg: float) -> float | None:
    if roasted_input_kg <= 0:
        return None
    return round(((roasted_input_kg - dry_maggot_kg) / roasted_input_kg) * 100.0, 1)


def _to_harvest_response(log: HarvestRoastLog) -> HarvestResponse:
    box = log.batch.box if log.batch is not None else None
    return HarvestResponse(
        id=log.id,
        batch_id=log.batch_id,
        box_id=box.id if box is not None else None,
        box_code=box.code if box is not None else None,
        box_name=box.name if box is not None else None,
        rack_group=box.rack_group if box is not None else None,
        harvest_date=log.harvest_date,
        fresh_maggot_kg=log.fresh_maggot_kg,
        roasted_input_kg=log.roasted_input_kg,
        dry_maggot_kg=log.dry_maggot_kg,
        shrinkage_pct=_compute_shrinkage_pct(log.roasted_input_kg, log.dry_maggot_kg),
        kasgot_kg=log.kasgot_kg,
        kasgot_ready_date=log.kasgot_ready_date,
        notes=log.notes,
    )


@router.get("", response_model=HarvestListResponse)
def list_harvests(
    db: Session = Depends(get_db),
) -> HarvestListResponse:
    stmt = (
        select(HarvestRoastLog)
        .options(joinedload(HarvestRoastLog.batch).joinedload(Batch.box))
        .order_by(HarvestRoastLog.harvest_date.desc(), HarvestRoastLog.id.desc())
    )
    logs = list(db.scalars(stmt).all())

    total_fresh = sum(item.fresh_maggot_kg for item in logs)
    total_roasted = sum(item.roasted_input_kg for item in logs)
    total_dry = sum(item.dry_maggot_kg for item in logs)
    total_kasgot = sum(item.kasgot_kg for item in logs)

    summary = HarvestSummary(
        total_fresh_kg=round(total_fresh, 2),
        total_roasted_input_kg=round(total_roasted, 2),
        total_dry_kg=round(total_dry, 2),
        avg_shrinkage_pct=_compute_shrinkage_pct(total_roasted, total_dry),
        total_kasgot_kg=round(total_kasgot, 2),
        total_count=len(logs),
    )
    return HarvestListResponse(
        items=[_to_harvest_response(log) for log in logs],
        summary=summary,
    )


@router.post("", response_model=HarvestResponse, status_code=status.HTTP_201_CREATED)
def create_harvest(
    payload: HarvestCreate,
    db: Session = Depends(get_db),
) -> HarvestResponse:
    batch = db.scalar(
        select(Batch).options(joinedload(Batch.box)).where(Batch.id == payload.batch_id)
    )
    if batch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Batch dengan ID {payload.batch_id} tidak ditemukan.",
        )

    harvest_date = payload.harvest_date or _now_wib().date()
    kasgot_ready_date = payload.kasgot_ready_date
    if payload.kasgot_kg > 0 and kasgot_ready_date is None:
        kasgot_ready_date = harvest_date + timedelta(days=10)

    log = HarvestRoastLog(
        batch_id=payload.batch_id,
        harvest_date=harvest_date,
        fresh_maggot_kg=round(payload.fresh_maggot_kg, 2),
        roasted_input_kg=round(payload.roasted_input_kg, 2),
        dry_maggot_kg=round(payload.dry_maggot_kg, 2),
        kasgot_kg=round(payload.kasgot_kg, 2),
        kasgot_ready_date=kasgot_ready_date,
        notes=payload.notes,
    )
    db.add(log)

    if payload.mark_batch_harvested and batch.status == "active":
        batch.status = "harvested"
        batch.harvest_date = harvest_date

    db.commit()

    created = db.scalar(
        select(HarvestRoastLog)
        .options(joinedload(HarvestRoastLog.batch).joinedload(Batch.box))
        .where(HarvestRoastLog.id == log.id)
    )
    assert created is not None
    return _to_harvest_response(created)


@router.delete("/{harvest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_harvest(
    harvest_id: int,
    db: Session = Depends(get_db),
) -> Response:
    log = db.get(HarvestRoastLog, harvest_id)
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Log panen dengan ID {harvest_id} tidak ditemukan.",
        )

    db.delete(log)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
