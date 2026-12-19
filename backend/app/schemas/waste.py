from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

WasteSource = Literal["RUNA", "MBG", "LAINNYA"]
WASTE_SOURCES: tuple[WasteSource, ...] = ("RUNA", "MBG", "LAINNYA")


def normalize_waste_source(value: str) -> WasteSource:
    cleaned = value.strip().upper()
    if cleaned not in WASTE_SOURCES:
        raise ValueError("Sumber sampah harus bernilai 'RUNA', 'MBG', atau 'LAINNYA'.")
    return cleaned  # type: ignore[return-value]


class WasteLogCreate(BaseModel):
    log_date: date | None = None
    source: WasteSource = Field(..., examples=["RUNA"])
    weight_kg: float = Field(..., gt=0, examples=[12.5])
    pic_name: str = Field(..., min_length=1, max_length=100, examples=["Bu Siti"])
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("source", mode="before")
    @classmethod
    def validate_source(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_waste_source(value)
        return value

    @field_validator("pic_name")
    @classmethod
    def validate_pic_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama PIC tidak boleh kosong.")
        return cleaned

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class WasteLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    log_date: date
    source: WasteSource
    weight_kg: float
    pic_name: str
    notes: str | None


class WasteSummary(BaseModel):
    total_kg: float
    by_source: dict[WasteSource, float]
    monthly_kg: float
    total_count: int


class WasteListResponse(BaseModel):
    items: list[WasteLogResponse]
    summary: WasteSummary
