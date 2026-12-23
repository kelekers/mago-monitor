from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class HarvestCreate(BaseModel):
    batch_id: int = Field(..., gt=0)
    harvest_date: date | None = None
    maggot_kg: float = Field(..., gt=0, le=500, examples=[2.5])
    kasgot_kg: float = Field(default=0.0, ge=0, le=500, examples=[3.0])


class HarvestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    box_id: int
    box_name: str
    harvest_date: date
    cycle_days: int
    initial_larvae_gram: float | None = None
    total_feed_gram: float = 0.0
    maggot_kg: float
    kasgot_kg: float
    created_at: datetime


class HarvestSummary(BaseModel):
    total_maggot_kg: float
    total_kasgot_kg: float
    total_count: int


class HarvestListResponse(BaseModel):
    items: list[HarvestResponse]
    summary: HarvestSummary
