from datetime import date

from pydantic import BaseModel, ConfigDict, Field, field_validator


class K3ChecklistCreate(BaseModel):
    check_date: date | None = None
    pic_name: str = Field(..., min_length=1, max_length=100, examples=["Bu Siti"])
    gloves_mask: bool = False
    handwash: bool = False
    box_hygiene: bool = False
    gas_hose_safe: bool = False
    notes: str | None = Field(default=None, max_length=500)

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


class K3ChecklistResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    check_date: date
    pic_name: str
    gloves_mask: bool
    handwash: bool
    box_hygiene: bool
    gas_hose_safe: bool
    notes: str | None
    all_safe: bool


class K3Summary(BaseModel):
    today_completed: bool
    today_all_safe: bool
    gas_safe_today: bool
    total_checks: int
    compliance_rate_pct: float


class K3ListResponse(BaseModel):
    items: list[K3ChecklistResponse]
    summary: K3Summary
