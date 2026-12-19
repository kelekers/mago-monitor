from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.operations import WasteLog
from app.schemas.waste import (
    WASTE_SOURCES,
    WasteListResponse,
    WasteLogCreate,
    WasteLogResponse,
    WasteSource,
    WasteSummary,
    normalize_waste_source,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/waste", tags=["Waste Logs"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


@router.get("", response_model=WasteListResponse)
def list_waste_logs(
    source: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db),
) -> WasteListResponse:
    normalized_source: WasteSource | None = None
    if source is not None and source.strip() != "":
        try:
            normalized_source = normalize_waste_source(source)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    all_logs = list(
        db.scalars(
            select(WasteLog).order_by(WasteLog.log_date.desc(), WasteLog.id.desc())
        ).all()
    )

    today_wib = _now_wib().date()
    by_source: dict[WasteSource, float] = {src: 0.0 for src in WASTE_SOURCES}
    total_kg = 0.0
    monthly_kg = 0.0

    for log in all_logs:
        total_kg += log.weight_kg
        if log.source in by_source:
            by_source[log.source] += log.weight_kg  # type: ignore[index]
        if log.log_date.year == today_wib.year and log.log_date.month == today_wib.month:
            monthly_kg += log.weight_kg

    filtered_logs = (
        [log for log in all_logs if log.source == normalized_source]
        if normalized_source is not None
        else all_logs
    )
    limited_logs = filtered_logs[:limit]

    summary = WasteSummary(
        total_kg=round(total_kg, 2),
        by_source={src: round(val, 2) for src, val in by_source.items()},
        monthly_kg=round(monthly_kg, 2),
        total_count=len(all_logs),
    )
    return WasteListResponse(
        items=[WasteLogResponse.model_validate(item) for item in limited_logs],
        summary=summary,
    )


@router.post("", response_model=WasteLogResponse, status_code=status.HTTP_201_CREATED)
def create_waste_log(
    payload: WasteLogCreate,
    db: Session = Depends(get_db),
) -> WasteLogResponse:
    log = WasteLog(
        log_date=payload.log_date or _now_wib().date(),
        source=payload.source,
        weight_kg=round(payload.weight_kg, 2),
        pic_name=payload.pic_name,
        notes=payload.notes,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return WasteLogResponse.model_validate(log)


@router.delete("/{log_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_waste_log(
    log_id: int,
    db: Session = Depends(get_db),
) -> Response:
    log = db.get(WasteLog, log_id)
    if log is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Log sampah dengan ID {log_id} tidak ditemukan.",
        )

    db.delete(log)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
