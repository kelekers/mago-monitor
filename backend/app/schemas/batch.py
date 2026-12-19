from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

BatchStatus = Literal["active", "harvested", "cancelled"]
BatchPhase = Literal["hatchery", "feeding", "harvest_ready", "overdue"]


class BatchBoxInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    rack_group: str
    is_active: bool


class BatchCreate(BaseModel):
    box_id: int = Field(..., gt=0)
    start_date: date | None = None
    egg_gram: float | None = Field(default=None, ge=0)
    notes: str | None = None


class BatchUpdate(BaseModel):
    status: Literal["harvested", "cancelled"] | None = None
    harvest_date: date | None = None
    notes: str | None = None


class BatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    box_id: int
    box: BatchBoxInfo
    start_date: date
    egg_gram: float | None
    status: BatchStatus
    harvest_date: date | None
    notes: str | None
    age_days: int
    phase: BatchPhase
    reminder_text: str


ReminderCategory = Literal[
    "overdue",
    "harvest_ready",
    "hatchery_transfer",
    "kasgot_maturation",
]
ReminderPhase = Literal["hatchery", "feeding", "harvest_ready", "overdue", "kasgot"]


class ReminderItem(BaseModel):
    priority: int
    severity: Literal["danger", "warning", "info"]
    category: ReminderCategory
    batch_id: int
    box_id: int
    box_code: str
    box_name: str
    rack_group: str
    start_date: date
    age_days: int
    phase: ReminderPhase
    reminder_text: str
    kasgot_ready_date: date | None = None
