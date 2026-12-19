from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.operations import PondTrial
from app.schemas.pond_trial import (
    PondTrialCreate,
    PondTrialListResponse,
    PondTrialResponse,
    PondTrialSummary,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/pond-trials", tags=["Pond Trials"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


@router.get("", response_model=PondTrialListResponse)
def list_pond_trials(
    db: Session = Depends(get_db),
) -> PondTrialListResponse:
    trials = list(
        db.scalars(
            select(PondTrial).order_by(PondTrial.trial_date.desc(), PondTrial.id.desc())
        ).all()
    )

    uji_weights = [t.avg_weight_gram for t in trials if t.pond_type == "uji"]
    kontrol_weights = [t.avg_weight_gram for t in trials if t.pond_type == "kontrol"]
    mortality_uji = sum(t.mortality_count for t in trials if t.pond_type == "uji")
    mortality_kontrol = sum(t.mortality_count for t in trials if t.pond_type == "kontrol")
    total_pellet_saved = sum(t.pellet_saved_rp for t in trials)
    unique_partners = {t.partner_name.strip().lower() for t in trials if t.partner_name.strip()}

    summary = PondTrialSummary(
        avg_weight_uji_gram=(
            round(sum(uji_weights) / len(uji_weights), 1) if uji_weights else None
        ),
        avg_weight_kontrol_gram=(
            round(sum(kontrol_weights) / len(kontrol_weights), 1) if kontrol_weights else None
        ),
        total_pellet_saved_rp=total_pellet_saved,
        mortality_uji=mortality_uji,
        mortality_kontrol=mortality_kontrol,
        partner_count=len(unique_partners),
        total_count=len(trials),
    )
    return PondTrialListResponse(
        items=[PondTrialResponse.model_validate(item) for item in trials],
        summary=summary,
    )


@router.post("", response_model=PondTrialResponse, status_code=status.HTTP_201_CREATED)
def create_pond_trial(
    payload: PondTrialCreate,
    db: Session = Depends(get_db),
) -> PondTrialResponse:
    trial = PondTrial(
        trial_date=payload.trial_date or _now_wib().date(),
        partner_name=payload.partner_name,
        pond_type=payload.pond_type,
        sample_fish_count=payload.sample_fish_count,
        avg_weight_gram=round(payload.avg_weight_gram, 1),
        pellet_saved_rp=payload.pellet_saved_rp,
        mortality_count=payload.mortality_count,
        notes=payload.notes,
    )
    db.add(trial)
    db.commit()
    db.refresh(trial)
    return PondTrialResponse.model_validate(trial)


@router.delete("/{trial_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pond_trial(
    trial_id: int,
    db: Session = Depends(get_db),
) -> Response:
    trial = db.get(PondTrial, trial_id)
    if trial is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Catatan uji kolam dengan ID {trial_id} tidak ditemukan.",
        )

    db.delete(trial)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
