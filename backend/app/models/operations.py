from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.biopond import Batch


class WasteLog(Base):
    __tablename__ = "waste_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(30), nullable=False)
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False)
    pic_name: Mapped[str] = mapped_column(String(100), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class HarvestRoastLog(Base):
    __tablename__ = "harvest_roast_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("batches.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    harvest_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    fresh_maggot_kg: Mapped[float] = mapped_column(Float, nullable=False)
    roasted_input_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    dry_maggot_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    kasgot_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    kasgot_ready_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    batch: Mapped["Batch"] = relationship("Batch", back_populates="harvest_roast_logs")


class PondTrial(Base):
    __tablename__ = "pond_trials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    trial_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    partner_name: Mapped[str] = mapped_column(String(120), nullable=False)
    pond_type: Mapped[str] = mapped_column(String(20), nullable=False)
    sample_fish_count: Mapped[int] = mapped_column(Integer, nullable=False)
    avg_weight_gram: Mapped[float] = mapped_column(Float, nullable=False)
    pellet_saved_rp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    mortality_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class CashTransaction(Base):
    __tablename__ = "cash_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tx_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    tx_type: Mapped[str] = mapped_column(String(20), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    amount_rp: Mapped[int] = mapped_column(Integer, nullable=False)
    kader_share_rp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    lembaga_share_rp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ops_share_rp: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)


class PicketSchedule(Base):
    __tablename__ = "picket_schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day_of_week: Mapped[str] = mapped_column(String(20), nullable=False)
    pic_name: Mapped[str] = mapped_column(String(100), nullable=False)
    shift_type: Mapped[str] = mapped_column(String(20), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class K3Checklist(Base):
    __tablename__ = "k3_checklists"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    check_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    pic_name: Mapped[str] = mapped_column(String(100), nullable=False)
    gloves_mask: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    handwash: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    box_hygiene: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    gas_hose_safe: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
