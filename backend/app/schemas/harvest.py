from datetime import date

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class HarvestCreate(BaseModel):
    batch_id: int = Field(..., gt=0)
    harvest_date: date | None = None
    fresh_maggot_kg: float = Field(..., ge=0, examples=[8.5])
    roasted_input_kg: float = Field(default=0.0, ge=0, examples=[6.0])
    dry_maggot_kg: float = Field(default=0.0, ge=0, examples=[2.0])
    kasgot_kg: float = Field(default=0.0, ge=0, examples=[12.0])
    kasgot_ready_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)
    mark_batch_harvested: bool = True

    @field_validator("notes")
    @classmethod
    def validate_notes(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_weights(self) -> "HarvestCreate":
        if self.fresh_maggot_kg > 0 and self.roasted_input_kg > self.fresh_maggot_kg:
            raise ValueError(
                "Berat masuk roaster (roasted_input_kg) tidak boleh melebihi berat maggot segar (fresh_maggot_kg)."
            )
        if self.dry_maggot_kg > self.roasted_input_kg:
            raise ValueError(
                "Berat maggot kering (dry_maggot_kg) tidak boleh melebihi berat masuk roaster (roasted_input_kg)."
            )
        return self


class HarvestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    box_id: int | None = None
    box_code: str | None = None
    box_name: str | None = None
    rack_group: str | None = None
    harvest_date: date
    fresh_maggot_kg: float
    roasted_input_kg: float
    dry_maggot_kg: float
    shrinkage_pct: float | None = None
    kasgot_kg: float
    kasgot_ready_date: date | None
    notes: str | None


class HarvestSummary(BaseModel):
    total_fresh_kg: float
    total_roasted_input_kg: float
    total_dry_kg: float
    avg_shrinkage_pct: float | None
    total_kasgot_kg: float
    total_count: int


class HarvestListResponse(BaseModel):
    items: list[HarvestResponse]
    summary: HarvestSummary
