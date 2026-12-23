from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

BatchStatus = Literal["active", "harvested", "cancelled"]
BatchPhase = Literal["hatchery", "feeding", "harvest_ready", "overdue"]
FeedStatus = Literal["needs_feed", "soon", "ok", "harvest_ready", "no_weight"]


class BatchBoxInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    rack_group: str
    is_active: bool


class FeedingPredictionSchema(BaseModel):
    daily_need_gram: float | None = None
    recommended_feed_gram: float | None = None
    remaining_feed_gram: float | None = None
    hours_until_next_feed: float | None = None
    next_feed_at: datetime | None = None
    feed_status: FeedStatus


class BatchCreate(BaseModel):
    box_id: int = Field(..., gt=0)
    start_date: date | None = None
    initial_larvae_gram: float = Field(..., gt=0, le=5000, examples=[50.0])


class BatchUpdate(BaseModel):
    status: Literal["harvested", "cancelled"] | None = None
    harvest_date: date | None = None
    initial_larvae_gram: float | None = Field(default=None, gt=0, le=5000)


class BatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    box_id: int
    box: BatchBoxInfo
    start_date: date
    initial_larvae_gram: float | None = None
    status: BatchStatus
    harvest_date: date | None
    age_days: int
    phase: BatchPhase
    total_feed_gram: float = 0.0
    today_feed_gram: float = 0.0
    last_feed_gram: float | None = None
    last_fed_at: datetime | None = None
    feed_count: int = 0
    prediction: FeedingPredictionSchema


class FeedingLogCreate(BaseModel):
    amount_gram: float = Field(..., gt=0, le=50000, examples=[500.0])
    feed_date: date | None = None


class FeedingLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    feed_date: date
    amount_gram: float
    created_at: datetime


class FeedingListResponse(BaseModel):
    batch_id: int
    total_feed_gram: float
    today_feed_gram: float
    items: list[FeedingLogResponse]
