from datetime import date, datetime

from sqlalchemy import Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.types import UTCDateTime, utcnow


class BiopondBox(Base):
    __tablename__ = "biopond_boxes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    rack_group: Mapped[str] = mapped_column(String(50), nullable=False, default="Umum")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)

    batches: Mapped[list["Batch"]] = relationship(
        "Batch",
        back_populates="box",
        order_by="Batch.id.desc()",
    )


class Batch(Base):
    __tablename__ = "batches"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    box_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("biopond_boxes.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    initial_larvae_gram: Mapped[float | None] = mapped_column(Float, nullable=True)
    egg_gram: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active", index=True)
    harvest_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    box: Mapped["BiopondBox"] = relationship("BiopondBox", back_populates="batches")
    feeding_logs: Mapped[list["FeedingLog"]] = relationship(
        "FeedingLog",
        back_populates="batch",
        cascade="all, delete-orphan",
        order_by="FeedingLog.feed_date.desc(), FeedingLog.id.desc()",
    )
    harvest_logs: Mapped[list["HarvestLog"]] = relationship(
        "HarvestLog",
        back_populates="batch",
        cascade="all, delete-orphan",
        order_by="HarvestLog.harvest_date.desc(), HarvestLog.id.desc()",
    )


class FeedingLog(Base):
    __tablename__ = "feeding_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("batches.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    feed_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    amount_gram: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)

    batch: Mapped["Batch"] = relationship("Batch", back_populates="feeding_logs")


class HarvestLog(Base):
    __tablename__ = "harvest_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("batches.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )
    harvest_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    maggot_kg: Mapped[float] = mapped_column(Float, nullable=False)
    kasgot_kg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False, default=utcnow)

    batch: Mapped["Batch"] = relationship("Batch", back_populates="harvest_logs")
