from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.biopond import BiopondBox
from app.schemas.box import ActiveBatchSummary, BoxCreate, BoxResponse, BoxUpdate
from app.services.batch_service import calculate_batch_cycle

router = APIRouter(prefix="/boxes", tags=["Boxes"])


def _to_box_response(box: BiopondBox) -> BoxResponse:
    active_batch = next((b for b in box.batches if b.status == "active"), None)
    summary: ActiveBatchSummary | None = None
    if active_batch is not None:
        cycle = calculate_batch_cycle(active_batch.start_date)
        summary = ActiveBatchSummary(
            batch_id=active_batch.id,
            start_date=active_batch.start_date,
            egg_gram=active_batch.egg_gram,
            notes=active_batch.notes,
            age_days=cycle.age_days,
            phase=cycle.phase,
            reminder_text=cycle.reminder_text,
        )

    return BoxResponse(
        id=box.id,
        code=box.code,
        name=box.name,
        rack_group=box.rack_group,
        is_active=box.is_active,
        created_at=box.created_at,
        active_batch=summary,
    )


@router.get("", response_model=list[BoxResponse])
def list_boxes(
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[BoxResponse]:
    stmt = select(BiopondBox).options(selectinload(BiopondBox.batches)).order_by(BiopondBox.id.asc())
    if not include_inactive:
        stmt = stmt.where(BiopondBox.is_active.is_(True))

    boxes = list(db.scalars(stmt).all())
    return [_to_box_response(box) for box in boxes]


@router.post("", response_model=BoxResponse, status_code=status.HTTP_201_CREATED)
def create_box(
    payload: BoxCreate,
    db: Session = Depends(get_db),
) -> BoxResponse:
    normalized_code = payload.code.strip().upper()
    existing = db.scalar(select(BiopondBox).where(BiopondBox.code == normalized_code))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kode boks '{normalized_code}' sudah terdaftar.",
        )

    box = BiopondBox(
        code=normalized_code,
        name=payload.name.strip(),
        rack_group=payload.rack_group.strip(),
        is_active=payload.is_active,
    )
    db.add(box)
    db.commit()
    db.refresh(box)
    return BoxResponse(
        id=box.id,
        code=box.code,
        name=box.name,
        rack_group=box.rack_group,
        is_active=box.is_active,
        created_at=box.created_at,
        active_batch=None,
    )


@router.patch("/{box_id}", response_model=BoxResponse)
def update_box(
    box_id: int,
    payload: BoxUpdate,
    db: Session = Depends(get_db),
) -> BoxResponse:
    stmt = (
        select(BiopondBox)
        .options(selectinload(BiopondBox.batches))
        .where(BiopondBox.id == box_id)
    )
    box = db.scalar(stmt)
    if box is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Boks dengan ID {box_id} tidak ditemukan.",
        )

    if payload.name is not None:
        box.name = payload.name.strip()
    if payload.rack_group is not None:
        box.rack_group = payload.rack_group.strip()
    if payload.is_active is not None:
        box.is_active = payload.is_active

    db.commit()
    db.refresh(box)
    return _to_box_response(box)
