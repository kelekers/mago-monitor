from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.operations import K3Checklist
from app.schemas.k3 import (
    K3ChecklistCreate,
    K3ChecklistResponse,
    K3ListResponse,
    K3Summary,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/k3", tags=["K3 Checklist"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


def _is_all_safe(item: K3Checklist) -> bool:
    return bool(
        item.gloves_mask
        and item.handwash
        and item.box_hygiene
        and item.gas_hose_safe
    )


def _to_response(item: K3Checklist) -> K3ChecklistResponse:
    return K3ChecklistResponse(
        id=item.id,
        check_date=item.check_date,
        pic_name=item.pic_name,
        gloves_mask=item.gloves_mask,
        handwash=item.handwash,
        box_hygiene=item.box_hygiene,
        gas_hose_safe=item.gas_hose_safe,
        notes=item.notes,
        all_safe=_is_all_safe(item),
    )


@router.get("", response_model=K3ListResponse)
def list_k3_checklists(
    limit: int = Query(default=30, ge=1, le=500),
    db: Session = Depends(get_db),
) -> K3ListResponse:
    all_items = list(
        db.scalars(
            select(K3Checklist).order_by(
                K3Checklist.check_date.desc(),
                K3Checklist.id.desc(),
            )
        ).all()
    )

    today_wib = _now_wib().date()
    today_items = [item for item in all_items if item.check_date == today_wib]
    latest_today = today_items[0] if today_items else None

    total_checks = len(all_items)
    compliant_count = sum(1 for item in all_items if _is_all_safe(item))
    compliance_rate_pct = (
        round((compliant_count / total_checks) * 100.0, 1) if total_checks > 0 else 0.0
    )

    summary = K3Summary(
        today_completed=latest_today is not None,
        today_all_safe=_is_all_safe(latest_today) if latest_today is not None else False,
        gas_safe_today=bool(latest_today.gas_hose_safe) if latest_today is not None else False,
        total_checks=total_checks,
        compliance_rate_pct=compliance_rate_pct,
    )

    limited_items = all_items[:limit]
    return K3ListResponse(
        items=[_to_response(item) for item in limited_items],
        summary=summary,
    )


@router.post("", response_model=K3ChecklistResponse, status_code=status.HTTP_201_CREATED)
def create_k3_checklist(
    payload: K3ChecklistCreate,
    db: Session = Depends(get_db),
) -> K3ChecklistResponse:
    entry = K3Checklist(
        check_date=payload.check_date or _now_wib().date(),
        pic_name=payload.pic_name,
        gloves_mask=payload.gloves_mask,
        handwash=payload.handwash,
        box_hygiene=payload.box_hygiene,
        gas_hose_safe=payload.gas_hose_safe,
        notes=payload.notes,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return _to_response(entry)


@router.delete("/{check_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_k3_checklist(
    check_id: int,
    db: Session = Depends(get_db),
) -> Response:
    entry = db.get(K3Checklist, check_id)
    if entry is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Checklist K3 dengan ID {check_id} tidak ditemukan.",
        )

    db.delete(entry)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
