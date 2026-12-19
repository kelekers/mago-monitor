from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PondType = Literal["uji", "kontrol"]


def normalize_pond_type(value: str) -> PondType:
    cleaned = value.strip().lower()
    if cleaned not in ("uji", "kontrol"):
        raise ValueError("Tipe kolam harus bernilai 'uji' atau 'kontrol'.")
    return cleaned  # type: ignore[return-value]


class PondTrialCreate(BaseModel):
    trial_date: date | None = None
    partner_name: str = Field(..., min_length=1, max_length=120, examples=["Pak Ujang"])
    pond_type: PondType = Field(..., examples=["uji"])
    sample_fish_count: int = Field(..., gt=0, examples=[20])
    avg_weight_gram: float = Field(..., gt=0, examples=[145.5])
    pellet_saved_rp: int = Field(default=0, ge=0, examples=[45000])
    mortality_count: int = Field(default=0, ge=0, examples=[0])
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("pond_type", mode="before")
    @classmethod
    def validate_pond_type(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_pond_type(value)
        return value

    @field_validator("partner_name")
    @classmethod
    def validate_partner_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama pembudidaya mitra tidak boleh kosong.")
        return cleaned

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class PondTrialResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    trial_date: date
    partner_name: str
    pond_type: PondType
    sample_fish_count: int
    avg_weight_gram: float
    pellet_saved_rp: int
    mortality_count: int
    notes: str | None


class PondTrialSummary(BaseModel):
    avg_weight_uji_gram: float | None
    avg_weight_kontrol_gram: float | None
    total_pellet_saved_rp: int
    mortality_uji: int
    mortality_kontrol: int
    partner_count: int
    total_count: int


class PondTrialListResponse(BaseModel):
    items: list[PondTrialResponse]
    summary: PondTrialSummary
