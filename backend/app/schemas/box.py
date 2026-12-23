from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.batch import FeedingPredictionSchema


class ActiveBatchSummary(BaseModel):
    batch_id: int
    start_date: date
    initial_larvae_gram: float | None = None
    age_days: int
    phase: Literal["hatchery", "feeding", "harvest_ready", "overdue"]
    total_feed_gram: float = 0.0
    today_feed_gram: float = 0.0
    last_feed_gram: float | None = None
    last_fed_at: datetime | None = None
    feed_count: int = 0
    prediction: FeedingPredictionSchema


class BoxCreate(BaseModel):
    code: str | None = Field(default=None, min_length=1, max_length=50, examples=["BOX-13"])
    name: str = Field(..., min_length=1, max_length=100, examples=["Boks 13"])
    rack_group: str = Field(default="Umum", min_length=1, max_length=50, examples=["Rak E"])
    is_active: bool = True


class BoxUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    rack_group: str | None = Field(default=None, min_length=1, max_length=50)
    is_active: bool | None = None


class BoxResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    rack_group: str
    is_active: bool
    created_at: datetime
    active_batch: ActiveBatchSummary | None = None
