r"""Seed realistic sample data for documentation/demo screenshots.

Usage (PowerShell):
  $env:DATABASE_URL="postgresql://..."
  .\.venv\Scripts\python.exe seed_demo.py
"""

from datetime import date, datetime, timedelta, timezone
import math

from sqlalchemy import select

import app.models  # noqa: F401
from app.database import Base, SessionLocal, engine
from app.models.biopond import Batch, BiopondBox
from app.models.operations import (
    CashTransaction,
    HarvestRoastLog,
    K3Checklist,
    PicketSchedule,
    PondTrial,
    WasteLog,
)
from app.models.sensor import SensorReading
from app.services.seeder import seed_default_boxes

WIB = timezone(timedelta(hours=7))


def today_wib() -> date:
    return datetime.now(WIB).date()


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_default_boxes(db)
        boxes = list(db.scalars(select(BiopondBox).order_by(BiopondBox.code.asc())))
        box_by_code = {b.code: b for b in boxes}
        today = today_wib()
        now_utc = datetime.now(timezone.utc)

        # 1. Sensor readings (last 24 hours, every 1 hour, latest ~2 min ago = Online!)
        existing_sensor = db.scalar(select(SensorReading.id).limit(1))
        if existing_sensor is None:
            for i in range(24, -1, -1):
                ts = now_utc - timedelta(hours=i)
                if i == 0:
                    ts = now_utc - timedelta(minutes=2)
                    temp = 28.5
                    hum = 65.0
                else:
                    phase = (24 - i) / 24.0 * 2.0 * math.pi
                    temp = round(28.6 + 1.2 * math.sin(phase - 0.6), 1)
                    hum = round(65.5 - 3.2 * math.sin(phase - 0.6), 1)
                db.add(
                    SensorReading(
                        device_id="ESP32-DHT22-01",
                        temperature_c=temp,
                        humidity_pct=hum,
                        recorded_at=ts,
                    )
                )
            print("Seeded 25 sensor readings (latest: 28.5°C, 65.0%, Online).")
        else:
            print("Sensor readings already exist; skipping.")

        # 2. Batches (colorful mix of hatchery, feeding, harvest_ready, harvested)
        existing_batch = db.scalar(select(Batch.id).limit(1))
        harvested_batch_1 = None
        harvested_batch_2 = None
        if existing_batch is None:
            # Active boxes: 1..8 (days inclusive: age_days = (today - start_date).days + 1)
            active_specs = [
                ("BOX-01", 3, 3.0, "Fase tetas, media lembut"),
                ("BOX-02", 7, 4.0, "Pakan sayur RUNA"),
                ("BOX-03", 12, 5.0, "Pertumbuhan aktif"),
                ("BOX-04", 18, 5.0, "Siap panen minggu ini"),
                ("BOX-05", 21, 5.0, "Panen puncak protein hari ini"),
                ("BOX-06", 1, 3.0, "Baru masuk telur BSF"),
                ("BOX-07", 10, 4.0, "Pakan campuran MBG"),
                ("BOX-08", 15, 5.0, "Larva sudah besar"),
            ]
            for code, age_days, egg_g, note in active_specs:
                box = box_by_code.get(code)
                if box:
                    db.add(
                        Batch(
                            box_id=box.id,
                            start_date=today - timedelta(days=age_days - 1),
                            egg_gram=egg_g,
                            status="active",
                            notes=note,
                        )
                    )

            # Harvested batches for history (BOX-09, BOX-10)
            if "BOX-09" in box_by_code:
                harvested_batch_1 = Batch(
                    box_id=box_by_code["BOX-09"].id,
                    start_date=today - timedelta(days=24),
                    egg_gram=5.0,
                    status="harvested",
                    harvest_date=today - timedelta(days=3),
                    notes="Sisihkan 10% prepupa ke kandang kawin",
                )
                db.add(harvested_batch_1)
            if "BOX-10" in box_by_code:
                harvested_batch_2 = Batch(
                    box_id=box_by_code["BOX-10"].id,
                    start_date=today - timedelta(days=30),
                    egg_gram=4.5,
                    status="harvested",
                    harvest_date=today - timedelta(days=9),
                    notes="Panen perdana siklus Desember",
                )
                db.add(harvested_batch_2)
            db.flush()
            print("Seeded 8 active batches + 2 harvested batches.")
        else:
            print("Batches already exist; skipping.")

        # 3. Picket Schedules (Senin - Minggu)
        existing_picket = db.scalar(select(PicketSchedule.id).limit(1))
        if existing_picket is None:
            picket_rows = [
                ("Senin", "Bu Siti", "sekolah"),
                ("Senin", "Bu Ani", "libur"),
                ("Selasa", "Bu Dewi", "sekolah"),
                ("Selasa", "Kang Dedi", "libur"),
                ("Rabu", "Bu Rina", "sekolah"),
                ("Rabu", "Bu Yati", "libur"),
                ("Kamis", "Bu Siti", "sekolah"),
                ("Kamis", "Bu Nani", "libur"),
                ("Jumat", "Bu Ani", "sekolah"),
                ("Jumat", "Kang Dedi", "libur"),
                ("Sabtu", "Bu Dewi", "sekolah"),
                ("Sabtu", "Bu Rina", "libur"),
                ("Minggu", "Bu Yati", "sekolah"),
                ("Minggu", "Bu Nani", "libur"),
            ]
            for day, pic, shift in picket_rows:
                db.add(
                    PicketSchedule(
                        day_of_week=day,
                        pic_name=pic,
                        shift_type=shift,
                        is_active=True,
                    )
                )
            print("Seeded 14 daily picket entries (Senin–Minggu).")
        else:
            print("Picket schedules already exist; skipping.")

        # 4. Waste Logs
        existing_waste = db.scalar(select(WasteLog.id).limit(1))
        if existing_waste is None:
            waste_rows = [
                (0, "RUNA", 12.5, "Bu Siti", "Sisa sayur & nasi, sudah ditiriskan"),
                (0, "MBG", 15.0, "Bu Dewi", "Sisa makan siang sekolah"),
                (1, "RUNA", 10.0, "Bu Rina", "Limbah dapur warga RW 03"),
                (2, "LAINNYA", 8.5, "Kang Dedi", "Kulit buah pasar"),
                (3, "MBG", 14.0, "Bu Ani", "Sisa dapur MBG"),
                (4, "RUNA", 11.0, "Bu Yati", "Sayur layu & ampas"),
            ]
            for offset, src, kg, pic, note in waste_rows:
                db.add(
                    WasteLog(
                        log_date=today - timedelta(days=offset),
                        source=src,
                        weight_kg=kg,
                        pic_name=pic,
                        notes=note,
                    )
                )
            print("Seeded 6 waste logs.")
        else:
            print("Waste logs already exist; skipping.")

        # 5. Harvest & Roaster Logs
        existing_harvest = db.scalar(select(HarvestRoastLog.id).limit(1))
        if existing_harvest is None and harvested_batch_1 and harvested_batch_2:
            db.add(
                HarvestRoastLog(
                    batch_id=harvested_batch_1.id,
                    harvest_date=today - timedelta(days=3),
                    fresh_maggot_kg=12.0,
                    roasted_input_kg=6.0,
                    dry_maggot_kg=2.0,
                    kasgot_kg=14.5,
                    kasgot_ready_date=today + timedelta(days=7),
                    notes="Sangrai 40 menit api kecil",
                )
            )
            db.add(
                HarvestRoastLog(
                    batch_id=harvested_batch_2.id,
                    harvest_date=today - timedelta(days=9),
                    fresh_maggot_kg=10.5,
                    roasted_input_kg=5.0,
                    dry_maggot_kg=1.8,
                    kasgot_kg=12.0,
                    kasgot_ready_date=today + timedelta(days=1),
                    notes="Kualitas maggot bagus",
                )
            )
            print("Seeded 2 harvest & roaster logs.")
        else:
            print("Harvest logs already exist or no harvested batches; skipping.")

        # 6. Pond Trials
        existing_pond = db.scalar(select(PondTrial.id).limit(1))
        if existing_pond is None:
            pond_rows = [
                (1, "Pak Ujang", "uji", 20, 168.5, 65000, 0, "Nafsu makan sangat baik"),
                (1, "Pak Ujang", "kontrol", 20, 138.0, 0, 1, "Pakan pelet biasa"),
                (5, "Pak Asep", "uji", 20, 155.0, 45000, 0, "Pertumbuhan merata"),
                (5, "Pak Asep", "kontrol", 20, 132.5, 0, 2, "Pelet standar"),
            ]
            for offset, partner, ptype, count, weight, saved, mort, note in pond_rows:
                db.add(
                    PondTrial(
                        trial_date=today - timedelta(days=offset),
                        partner_name=partner,
                        pond_type=ptype,
                        sample_fish_count=count,
                        avg_weight_gram=weight,
                        pellet_saved_rp=saved,
                        mortality_count=mort,
                        notes=note,
                    )
                )
            print("Seeded 4 pond trial entries.")
        else:
            print("Pond trials already exist; skipping.")

        # 7. Cash Transactions (with exact 60:20:20 split on income)
        existing_cash = db.scalar(select(CashTransaction.id).limit(1))
        if existing_cash is None:
            incomes = [
                (1, "Maggot Kering", 200000, "Jual 2 kg maggot kering ke Pak Ujang"),
                (3, "Maggot Segar", 150000, "Jual 6 kg maggot segar ke mitra kolam"),
                (6, "Pupuk Kasgot", 75000, "Jual 15 kg Kasgot ke warga"),
            ]
            for offset, cat, amt, desc in incomes:
                kader = round(amt * 0.6)
                lembaga = round(amt * 0.2)
                ops = amt - kader - lembaga
                db.add(
                    CashTransaction(
                        tx_date=today - timedelta(days=offset),
                        tx_type="income",
                        category=cat,
                        amount_rp=amt,
                        kader_share_rp=kader,
                        lembaga_share_rp=lembaga,
                        ops_share_rp=ops,
                        description=desc,
                    )
                )
            expenses = [
                (2, "LPG 3 kg Roaster", 22000, "Isi ulang gas LPG 3 kg"),
                (5, "Listrik PLN", 30000, "Iuran listrik area kandang"),
            ]
            for offset, cat, amt, desc in expenses:
                db.add(
                    CashTransaction(
                        tx_date=today - timedelta(days=offset),
                        tx_type="expense",
                        category=cat,
                        amount_rp=amt,
                        kader_share_rp=0,
                        lembaga_share_rp=0,
                        ops_share_rp=0,
                        description=desc,
                    )
                )
            print("Seeded 5 cash transactions (3 income + 2 expense).")
        else:
            print("Cash transactions already exist; skipping.")

        # 8. K3 Checklists (including today = all safe!)
        existing_k3 = db.scalar(select(K3Checklist.id).limit(1))
        if existing_k3 is None:
            k3_rows = [
                (0, "Bu Dewi", True, True, True, True, "Semua aman, siap sangrai"),
                (1, "Bu Ani", True, True, True, True, "Area bersih dan rapi"),
                (2, "Bu Rina", True, True, True, True, "Selang gas dicek aman"),
            ]
            for offset, pic, gm, hw, bh, gas, note in k3_rows:
                db.add(
                    K3Checklist(
                        check_date=today - timedelta(days=offset),
                        pic_name=pic,
                        gloves_mask=gm,
                        handwash=hw,
                        box_hygiene=bh,
                        gas_hose_safe=gas,
                        notes=note,
                    )
                )
            print("Seeded 3 K3 checklists (today = Aman).")
        else:
            print("K3 checklists already exist; skipping.")

        db.commit()
        print("DEMO_SEED_DONE")
    finally:
        db.close()


if __name__ == "__main__":
    main()
