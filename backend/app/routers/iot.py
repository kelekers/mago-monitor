import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.sensor import SensorReading
from app.schemas.iot import (
    DHT22IngestResponse,
    DHT22Payload,
    SensorHistoryPoint,
    SensorHistoryResponse,
    SensorLatestResponse,
    SensorReadingResponse,
)
from app.services.sensor_service import build_latest_sensor_status, evaluate_dht22

router = APIRouter(prefix="/iot", tags=["IoT DHT22"])


def verify_iot_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    if not x_api_key or not secrets.compare_digest(x_api_key, settings.IOT_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API Key tidak valid atau kosong.",
        )


@router.post(
    "/dht22",
    response_model=DHT22IngestResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_iot_api_key)],
)
def ingest_dht22_reading(
    payload: DHT22Payload,
    db: Session = Depends(get_db),
) -> DHT22IngestResponse:
    reading = SensorReading(
        device_id=payload.device_id.strip(),
        temperature_c=payload.temperature_c,
        humidity_pct=payload.humidity_pct,
        recorded_at=datetime.now(timezone.utc),
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)

    evaluation = evaluate_dht22(reading.temperature_c, reading.humidity_pct)
    return DHT22IngestResponse(
        reading=SensorReadingResponse.model_validate(reading),
        status=evaluation.status,
        recommendations=evaluation.recommendations,
    )


@router.get("/latest", response_model=SensorLatestResponse)
def get_latest_reading(
    db: Session = Depends(get_db),
) -> SensorLatestResponse:
    latest = db.scalar(
        select(SensorReading).order_by(SensorReading.recorded_at.desc(), SensorReading.id.desc()).limit(1)
    )
    reading, minutes_since_last, is_offline, sensor_status, recommendations = (
        build_latest_sensor_status(latest)
    )
    return SensorLatestResponse(
        reading=reading,
        minutes_since_last=minutes_since_last,
        is_offline=is_offline,
        status=sensor_status,
        recommendations=recommendations,
    )


@router.get("/history", response_model=SensorHistoryResponse)
def get_reading_history(
    hours: int = Query(default=24, ge=1, le=720),
    db: Session = Depends(get_db),
) -> SensorHistoryResponse:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    stmt = (
        select(SensorReading)
        .where(SensorReading.recorded_at >= cutoff)
        .order_by(SensorReading.recorded_at.asc(), SensorReading.id.asc())
    )
    readings = list(db.scalars(stmt).all())
    points = [SensorHistoryPoint.model_validate(item) for item in readings]
    return SensorHistoryResponse(
        hours=hours,
        count=len(points),
        points=points,
    )
