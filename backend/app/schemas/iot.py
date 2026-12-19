from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SensorStatus = Literal["optimal", "warning", "danger", "offline"]


class DHT22Payload(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=100, examples=["esp32-cibunian-01"])
    temperature_c: float = Field(..., ge=-10.0, le=80.0, examples=[28.5])
    humidity_pct: float = Field(..., ge=0.0, le=100.0, examples=[65.0])


class SensorReadingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: str
    temperature_c: float
    humidity_pct: float
    recorded_at: datetime


class DHT22IngestResponse(BaseModel):
    reading: SensorReadingResponse
    status: Literal["optimal", "warning", "danger"]
    recommendations: list[str]


class SensorLatestResponse(BaseModel):
    reading: SensorReadingResponse | None
    minutes_since_last: float | None
    is_offline: bool
    status: SensorStatus
    recommendations: list[str]


class SensorHistoryPoint(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: str
    temperature_c: float
    humidity_pct: float
    recorded_at: datetime


class SensorHistoryResponse(BaseModel):
    hours: int
    count: int
    points: list[SensorHistoryPoint]
