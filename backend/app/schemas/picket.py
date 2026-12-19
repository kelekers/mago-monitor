from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

DayOfWeek = Literal["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
ShiftType = Literal["sekolah", "libur"]

DAY_ORDER: dict[str, int] = {
    "Senin": 0,
    "Selasa": 1,
    "Rabu": 2,
    "Kamis": 3,
    "Jumat": 4,
    "Sabtu": 5,
    "Minggu": 6,
}

PYTHON_WEEKDAY_TO_DAY: dict[int, DayOfWeek] = {
    0: "Senin",
    1: "Selasa",
    2: "Rabu",
    3: "Kamis",
    4: "Jumat",
    5: "Sabtu",
    6: "Minggu",
}

_DAY_LOOKUP: dict[str, DayOfWeek] = {day.lower(): day for day in PYTHON_WEEKDAY_TO_DAY.values()}


def _normalize_day_of_week(value: str) -> DayOfWeek:
    cleaned = value.strip().lower()
    if cleaned not in _DAY_LOOKUP:
        allowed = ", ".join(DAY_ORDER.keys())
        raise ValueError(f"Hari tidak valid. Gunakan salah satu dari: {allowed}.")
    return _DAY_LOOKUP[cleaned]


def _normalize_shift_type(value: str) -> ShiftType:
    cleaned = value.strip().lower()
    if cleaned not in ("sekolah", "libur"):
        raise ValueError("Jenis shift harus bernilai 'sekolah' atau 'libur'.")
    return cleaned  # type: ignore[return-value]


class PicketCreate(BaseModel):
    day_of_week: DayOfWeek = Field(..., examples=["Senin"])
    pic_name: str = Field(..., min_length=1, max_length=100, examples=["Bu Siti"])
    shift_type: ShiftType = Field(..., examples=["sekolah"])
    is_active: bool = True

    @field_validator("day_of_week", mode="before")
    @classmethod
    def validate_day(cls, value: object) -> object:
        if isinstance(value, str):
            return _normalize_day_of_week(value)
        return value

    @field_validator("shift_type", mode="before")
    @classmethod
    def validate_shift(cls, value: object) -> object:
        if isinstance(value, str):
            return _normalize_shift_type(value)
        return value

    @field_validator("pic_name")
    @classmethod
    def validate_pic_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama petugas piket tidak boleh kosong.")
        return cleaned


class PicketUpdate(BaseModel):
    day_of_week: DayOfWeek | None = None
    pic_name: str | None = Field(default=None, min_length=1, max_length=100)
    shift_type: ShiftType | None = None
    is_active: bool | None = None

    @field_validator("day_of_week", mode="before")
    @classmethod
    def validate_day(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            return _normalize_day_of_week(value)
        return value

    @field_validator("shift_type", mode="before")
    @classmethod
    def validate_shift(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            return _normalize_shift_type(value)
        return value

    @field_validator("pic_name")
    @classmethod
    def validate_pic_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Nama petugas piket tidak boleh kosong.")
        return cleaned


class PicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    day_of_week: DayOfWeek
    pic_name: str
    shift_type: ShiftType
    is_active: bool


class PicketTodayResponse(BaseModel):
    date_wib: date
    day_of_week: DayOfWeek
    sekolah: list[PicketResponse]
    libur: list[PicketResponse]
    total: int
