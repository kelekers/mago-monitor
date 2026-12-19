from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.operations import CashTransaction
from app.schemas.cash import (
    CashListResponse,
    CashSummary,
    CashTransactionCreate,
    CashTransactionResponse,
    CashTxType,
    normalize_tx_type,
)

WIB = timezone(timedelta(hours=7))

router = APIRouter(prefix="/cash", tags=["Cash & Profit Sharing"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


def calculate_profit_shares(amount_rp: int) -> tuple[int, int, int]:
    """Split income into 60% Kader, 20% Lembaga, 20% Operasional with zero rounding drift."""
    kader_share = round(amount_rp * 0.60)
    lembaga_share = round(amount_rp * 0.20)
    ops_share = amount_rp - kader_share - lembaga_share
    return kader_share, lembaga_share, ops_share


@router.get("", response_model=CashListResponse)
def list_cash_transactions(
    tx_type: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> CashListResponse:
    normalized_type: CashTxType | None = None
    if tx_type is not None and tx_type.strip() != "":
        try:
            normalized_type = normalize_tx_type(tx_type)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    all_txs = list(
        db.scalars(
            select(CashTransaction).order_by(
                CashTransaction.tx_date.desc(),
                CashTransaction.id.desc(),
            )
        ).all()
    )

    total_income = sum(tx.amount_rp for tx in all_txs if tx.tx_type == "income")
    total_expense = sum(tx.amount_rp for tx in all_txs if tx.tx_type == "expense")
    total_kader = sum(tx.kader_share_rp for tx in all_txs if tx.tx_type == "income")
    total_lembaga = sum(tx.lembaga_share_rp for tx in all_txs if tx.tx_type == "income")
    total_ops = sum(tx.ops_share_rp for tx in all_txs if tx.tx_type == "income")

    filtered_txs = (
        [tx for tx in all_txs if tx.tx_type == normalized_type]
        if normalized_type is not None
        else all_txs
    )

    summary = CashSummary(
        total_income_rp=total_income,
        total_expense_rp=total_expense,
        net_balance_rp=total_income - total_expense,
        total_kader_share_rp=total_kader,
        total_lembaga_share_rp=total_lembaga,
        total_ops_share_rp=total_ops,
        remaining_ops_fund_rp=total_ops - total_expense,
        total_count=len(all_txs),
    )
    return CashListResponse(
        items=[CashTransactionResponse.model_validate(tx) for tx in filtered_txs],
        summary=summary,
    )


@router.post("", response_model=CashTransactionResponse, status_code=status.HTTP_201_CREATED)
def create_cash_transaction(
    payload: CashTransactionCreate,
    db: Session = Depends(get_db),
) -> CashTransactionResponse:
    if payload.tx_type == "income":
        kader_share, lembaga_share, ops_share = calculate_profit_shares(payload.amount_rp)
    else:
        kader_share, lembaga_share, ops_share = 0, 0, 0

    tx = CashTransaction(
        tx_date=payload.tx_date or _now_wib().date(),
        tx_type=payload.tx_type,
        category=payload.category,
        amount_rp=payload.amount_rp,
        kader_share_rp=kader_share,
        lembaga_share_rp=lembaga_share,
        ops_share_rp=ops_share,
        description=payload.description,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return CashTransactionResponse.model_validate(tx)


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_cash_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
) -> Response:
    tx = db.get(CashTransaction, tx_id)
    if tx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Transaksi kas dengan ID {tx_id} tidak ditemukan.",
        )

    db.delete(tx)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
