from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

CashTxType = Literal["income", "expense"]


def normalize_tx_type(value: str) -> CashTxType:
    cleaned = value.strip().lower()
    if cleaned not in ("income", "expense"):
        raise ValueError("Jenis transaksi harus bernilai 'income' atau 'expense'.")
    return cleaned  # type: ignore[return-value]


class CashTransactionCreate(BaseModel):
    tx_date: date | None = None
    tx_type: CashTxType = Field(..., examples=["income"])
    category: str = Field(..., min_length=1, max_length=80, examples=["Maggot Kering"])
    amount_rp: int = Field(..., gt=0, examples=[150000])
    description: str | None = Field(default=None, max_length=500)

    @field_validator("tx_type", mode="before")
    @classmethod
    def validate_tx_type(cls, value: object) -> object:
        if isinstance(value, str):
            return normalize_tx_type(value)
        return value

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Kategori transaksi tidak boleh kosong.")
        return cleaned

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class CashTransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tx_date: date
    tx_type: CashTxType
    category: str
    amount_rp: int
    kader_share_rp: int
    lembaga_share_rp: int
    ops_share_rp: int
    description: str | None


class CashSummary(BaseModel):
    total_income_rp: int
    total_expense_rp: int
    net_balance_rp: int
    total_kader_share_rp: int
    total_lembaga_share_rp: int
    total_ops_share_rp: int
    remaining_ops_fund_rp: int
    total_count: int


class CashListResponse(BaseModel):
    items: list[CashTransactionResponse]
    summary: CashSummary
