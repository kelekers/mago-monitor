import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.biopond import Batch, BiopondBox
from app.models.operations import (
    CashTransaction,
    HarvestRoastLog,
    K3Checklist,
    PondTrial,
    WasteLog,
)
from app.models.sensor import SensorReading
from app.schemas.reports import ReportSummaryResponse

WIB = timezone(timedelta(hours=7))

VALID_DATASETS = ("summary", "waste", "harvests", "pond_trials", "cash", "sensor", "k3")

router = APIRouter(prefix="/reports", tags=["Reports & CSV Export"])


def _now_wib() -> datetime:
    return datetime.now(WIB)


def _build_report_summary(db: Session) -> ReportSummaryResponse:
    active_boxes_count = (
        db.scalar(select(func.count(BiopondBox.id)).where(BiopondBox.is_active.is_(True))) or 0
    )
    active_batches_count = (
        db.scalar(select(func.count(Batch.id)).where(Batch.status == "active")) or 0
    )
    harvested_batches_count = (
        db.scalar(select(func.count(Batch.id)).where(Batch.status == "harvested")) or 0
    )

    waste_logs = list(db.scalars(select(WasteLog)).all())
    waste_runa_kg = round(
        sum(item.weight_kg for item in waste_logs if item.source == "RUNA"), 2
    )
    waste_mbg_kg = round(
        sum(item.weight_kg for item in waste_logs if item.source == "MBG"), 2
    )
    waste_other_kg = round(
        sum(item.weight_kg for item in waste_logs if item.source not in ("RUNA", "MBG")), 2
    )
    total_waste_kg = round(sum(item.weight_kg for item in waste_logs), 2)

    harvests = list(db.scalars(select(HarvestRoastLog)).all())
    total_fresh_maggot_kg = round(sum(item.fresh_maggot_kg for item in harvests), 2)
    total_dry_maggot_kg = round(sum(item.dry_maggot_kg for item in harvests), 2)
    total_kasgot_kg = round(sum(item.kasgot_kg for item in harvests), 2)

    sensor_row = db.execute(
        select(
            func.count(SensorReading.id),
            func.avg(SensorReading.temperature_c),
            func.avg(SensorReading.humidity_pct),
        )
    ).one()
    sensor_reading_count = int(sensor_row[0] or 0)
    avg_temp_c = round(float(sensor_row[1]), 1) if sensor_row[1] is not None else None
    avg_humidity_pct = round(float(sensor_row[2]), 1) if sensor_row[2] is not None else None

    pond_trials = list(db.scalars(select(PondTrial)).all())
    pond_trial_count = len(pond_trials)
    total_pellet_saved_rp = sum(item.pellet_saved_rp for item in pond_trials)

    cash_txs = list(db.scalars(select(CashTransaction)).all())
    total_income_rp = sum(tx.amount_rp for tx in cash_txs if tx.tx_type == "income")
    total_expense_rp = sum(tx.amount_rp for tx in cash_txs if tx.tx_type == "expense")
    kader_share_rp = sum(tx.kader_share_rp for tx in cash_txs if tx.tx_type == "income")
    lembaga_share_rp = sum(tx.lembaga_share_rp for tx in cash_txs if tx.tx_type == "income")
    ops_share_rp = sum(tx.ops_share_rp for tx in cash_txs if tx.tx_type == "income")
    remaining_ops_fund_rp = ops_share_rp - total_expense_rp

    k3_logs = list(db.scalars(select(K3Checklist)).all())
    k3_total_checks = len(k3_logs)
    k3_compliant = sum(
        1
        for item in k3_logs
        if item.gloves_mask and item.handwash and item.box_hygiene and item.gas_hose_safe
    )
    k3_compliance_rate_pct = (
        round((k3_compliant / k3_total_checks) * 100.0, 1) if k3_total_checks > 0 else 0.0
    )

    return ReportSummaryResponse(
        active_boxes_count=active_boxes_count,
        active_batches_count=active_batches_count,
        harvested_batches_count=harvested_batches_count,
        total_waste_kg=total_waste_kg,
        waste_runa_kg=waste_runa_kg,
        waste_mbg_kg=waste_mbg_kg,
        waste_other_kg=waste_other_kg,
        total_fresh_maggot_kg=total_fresh_maggot_kg,
        total_dry_maggot_kg=total_dry_maggot_kg,
        total_kasgot_kg=total_kasgot_kg,
        avg_temp_c=avg_temp_c,
        avg_humidity_pct=avg_humidity_pct,
        sensor_reading_count=sensor_reading_count,
        pond_trial_count=pond_trial_count,
        total_pellet_saved_rp=total_pellet_saved_rp,
        total_income_rp=total_income_rp,
        total_expense_rp=total_expense_rp,
        kader_share_rp=kader_share_rp,
        lembaga_share_rp=lembaga_share_rp,
        ops_share_rp=ops_share_rp,
        remaining_ops_fund_rp=remaining_ops_fund_rp,
        k3_total_checks=k3_total_checks,
        k3_compliance_rate_pct=k3_compliance_rate_pct,
    )


def _format_wib_timestamp(dt: datetime | None) -> str:
    if dt is None:
        return ""
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    return aware.astimezone(WIB).strftime("%Y-%m-%d %H:%M:%S WIB")


@router.get("/summary", response_model=ReportSummaryResponse)
def get_report_summary(
    db: Session = Depends(get_db),
) -> ReportSummaryResponse:
    return _build_report_summary(db)


@router.get("/export")
def export_report_csv(
    dataset: str = Query(default="summary"),
    db: Session = Depends(get_db),
) -> Response:
    normalized = dataset.strip().lower()
    if normalized not in VALID_DATASETS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Dataset '{dataset}' tidak valid. Pilihan yang tersedia: "
                f"{', '.join(VALID_DATASETS)}."
            ),
        )

    buffer = io.StringIO()
    buffer.write("\ufeff")  # UTF-8 BOM for clean Excel rendering
    writer = csv.writer(buffer)

    if normalized == "summary":
        s = _build_report_summary(db)
        writer.writerow(["Metrik", "Nilai", "Satuan"])
        rows = [
            ("Boks Biopond Aktif", s.active_boxes_count, "boks"),
            ("Batch Sedang Berjalan", s.active_batches_count, "batch"),
            ("Batch Selesai Panen", s.harvested_batches_count, "batch"),
            ("Total Sampah Organik Terkelola", s.total_waste_kg, "kg"),
            ("Sampah dari RUNA (Rumah Tangga)", s.waste_runa_kg, "kg"),
            ("Sampah dari Sekolah (MBG)", s.waste_mbg_kg, "kg"),
            ("Sampah dari Sumber Lainnya", s.waste_other_kg, "kg"),
            ("Total Panen Maggot Segar", s.total_fresh_maggot_kg, "kg"),
            ("Total Hasil Maggot Kering (Roaster)", s.total_dry_maggot_kg, "kg"),
            ("Total Pupuk Kasgot", s.total_kasgot_kg, "kg"),
            ("Rata-rata Suhu Kandang (DHT22)", s.avg_temp_c if s.avg_temp_c is not None else "-", "C"),
            ("Rata-rata Kelembapan Kandang (DHT22)", s.avg_humidity_pct if s.avg_humidity_pct is not None else "-", "%"),
            ("Jumlah Pembacaan Sensor DHT22", s.sensor_reading_count, "data"),
            ("Jumlah Pengamatan Uji Kolam Ikan", s.pond_trial_count, "catatan"),
            ("Total Penghematan Pelet Ikan", s.total_pellet_saved_rp, "Rp"),
            ("Total Pemasukan Kas", s.total_income_rp, "Rp"),
            ("Total Pengeluaran Operasional", s.total_expense_rp, "Rp"),
            ("Alokasi Upah Kader (60%)", s.kader_share_rp, "Rp"),
            ("Alokasi Kas Lembaga (20%)", s.lembaga_share_rp, "Rp"),
            ("Alokasi Dana Operasional (20%)", s.ops_share_rp, "Rp"),
            ("Sisa Dana Operasional", s.remaining_ops_fund_rp, "Rp"),
            ("Total Pemeriksaan K3", s.k3_total_checks, "checklist"),
            ("Tingkat Kepatuhan K3", s.k3_compliance_rate_pct, "%"),
        ]
        writer.writerows(rows)

    elif normalized == "waste":
        writer.writerow(["ID", "Tanggal", "Sumber", "Berat (kg)", "PIC", "Catatan"])
        logs = db.scalars(
            select(WasteLog).order_by(WasteLog.log_date.desc(), WasteLog.id.desc())
        ).all()
        for item in logs:
            writer.writerow(
                [
                    item.id,
                    item.log_date.isoformat(),
                    item.source,
                    item.weight_kg,
                    item.pic_name,
                    item.notes or "",
                ]
            )

    elif normalized == "harvests":
        writer.writerow(
            [
                "ID",
                "Tanggal Panen",
                "ID Batch",
                "Kode Boks",
                "Nama Boks",
                "Maggot Segar (kg)",
                "Input Sangrai (kg)",
                "Maggot Kering (kg)",
                "Rasio Susut (%)",
                "Kasgot (kg)",
                "Kasgot Siap Tanggal",
                "Catatan",
            ]
        )
        logs = db.scalars(
            select(HarvestRoastLog)
            .options(selectinload(HarvestRoastLog.batch).selectinload(Batch.box))
            .order_by(HarvestRoastLog.harvest_date.desc(), HarvestRoastLog.id.desc())
        ).all()
        for item in logs:
            box = item.batch.box if item.batch else None
            shrinkage = (
                round(((item.roasted_input_kg - item.dry_maggot_kg) / item.roasted_input_kg) * 100.0, 1)
                if item.roasted_input_kg > 0
                else ""
            )
            writer.writerow(
                [
                    item.id,
                    item.harvest_date.isoformat(),
                    item.batch_id,
                    box.code if box else "",
                    box.name if box else "",
                    item.fresh_maggot_kg,
                    item.roasted_input_kg,
                    item.dry_maggot_kg,
                    shrinkage,
                    item.kasgot_kg,
                    item.kasgot_ready_date.isoformat() if item.kasgot_ready_date else "",
                    item.notes or "",
                ]
            )

    elif normalized == "pond_trials":
        writer.writerow(
            [
                "ID",
                "Tanggal",
                "Nama Mitra",
                "Jenis Kolam",
                "Jumlah Sampel Ikan",
                "Rata-rata Bobot (gram)",
                "Hemat Pelet (Rp)",
                "Mortalitas (ekor)",
                "Catatan",
            ]
        )
        trials = db.scalars(
            select(PondTrial).order_by(PondTrial.trial_date.desc(), PondTrial.id.desc())
        ).all()
        for item in trials:
            writer.writerow(
                [
                    item.id,
                    item.trial_date.isoformat(),
                    item.partner_name,
                    item.pond_type,
                    item.sample_fish_count,
                    item.avg_weight_gram,
                    item.pellet_saved_rp,
                    item.mortality_count,
                    item.notes or "",
                ]
            )

    elif normalized == "cash":
        writer.writerow(
            [
                "ID",
                "Tanggal",
                "Jenis",
                "Kategori",
                "Nominal (Rp)",
                "Upah Kader 60% (Rp)",
                "Kas Lembaga 20% (Rp)",
                "Operasional 20% (Rp)",
                "Keterangan",
            ]
        )
        txs = db.scalars(
            select(CashTransaction).order_by(
                CashTransaction.tx_date.desc(), CashTransaction.id.desc()
            )
        ).all()
        for tx in txs:
            writer.writerow(
                [
                    tx.id,
                    tx.tx_date.isoformat(),
                    tx.tx_type,
                    tx.category,
                    tx.amount_rp,
                    tx.kader_share_rp,
                    tx.lembaga_share_rp,
                    tx.ops_share_rp,
                    tx.description or "",
                ]
            )

    elif normalized == "sensor":
        writer.writerow(
            ["ID", "Waktu (WIB)", "ID Perangkat", "Suhu (C)", "Kelembapan (%)"]
        )
        readings = db.scalars(
            select(SensorReading).order_by(
                SensorReading.recorded_at.desc(), SensorReading.id.desc()
            )
        ).all()
        for item in readings:
            writer.writerow(
                [
                    item.id,
                    _format_wib_timestamp(item.recorded_at),
                    item.device_id,
                    item.temperature_c,
                    item.humidity_pct,
                ]
            )

    elif normalized == "k3":
        writer.writerow(
            [
                "ID",
                "Tanggal",
                "PIC",
                "Sarung Tangan & Masker",
                "Cuci Tangan Sabun",
                "Kebersihan Biopond & Rak",
                "Selang & Regulator Gas Aman",
                "Status Lengkap",
                "Catatan",
            ]
        )
        checks = db.scalars(
            select(K3Checklist).order_by(
                K3Checklist.check_date.desc(), K3Checklist.id.desc()
            )
        ).all()
        for item in checks:
            all_safe = (
                item.gloves_mask
                and item.handwash
                and item.box_hygiene
                and item.gas_hose_safe
            )
            writer.writerow(
                [
                    item.id,
                    item.check_date.isoformat(),
                    item.pic_name,
                    "Ya" if item.gloves_mask else "Tidak",
                    "Ya" if item.handwash else "Tidak",
                    "Ya" if item.box_hygiene else "Tidak",
                    "Ya" if item.gas_hose_safe else "Tidak",
                    "Aman" if all_safe else "Perlu Perbaikan",
                    item.notes or "",
                ]
            )

    date_stamp = _now_wib().strftime("%Y%m%d")
    filename = f"mago_monitor_{normalized}_{date_stamp}.csv"

    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
