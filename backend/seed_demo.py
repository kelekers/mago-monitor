r"""Seed natural, sequentially-ordered sample data for presentations & community workshops.

Box layout (Rak A -> Rak D, filled neatly in chronological order):
  - Boks 1  (H+19) : Siap Panen  (75 g bibit)
  - Boks 2  (H+18) : Siap Panen  (50 g bibit)
  - Boks 3  (H+14) : Perlu Makan Sekarang (50 g bibit)
  - Boks 4  (H+12) : Sebentar Lagi Makan  (~2 jam lagi, 50 g bibit)
  - Boks 5  (H+10) : Aman / Cukup Pakan   (75 g bibit)
  - Boks 6  (H+8)  : Perlu Makan Sekarang (50 g bibit)
  - Boks 7  (H+6)  : Aman / Cukup Pakan   (50 g bibit)
  - Boks 8  (H+4)  : Aman / Cukup Pakan   (50 g bibit)
  - Boks 9  (H+2)  : Aman / Bibit Baru    (40 g bibit)
  - Boks 10..12    : Kosong (siap dipakai praktik mulai siklus baru saat workshop)

Historical harvests (Tab Panen):
  - 4 riwayat panen sebelumnya (Boks 12, Boks 11, Boks 10, Boks 9) -> total 12 kg Maggot & 16 kg Kasgot.

Usage (PowerShell):
  .\.venv\Scripts\python.exe seed_demo.py
  .\.venv\Scripts\python.exe seed_demo.py --reset   # reset boks/siklus/panen tanpa hapus data sensor IoT
"""

import argparse
from datetime import date, datetime, timedelta, timezone
import math

from sqlalchemy import delete, select

import app.models  # noqa: F401
from app.database import Base, SessionLocal, engine, ensure_schema_columns
from app.models.biopond import Batch, BiopondBox, FeedingLog, HarvestLog
from app.models.sensor import SensorReading
from app.services.batch_service import daily_feed_need_gram, predict_feeding_schedule
from app.services.seeder import seed_default_boxes

WIB = timezone(timedelta(hours=7))


def today_wib() -> date:
    return datetime.now(WIB).date()


def add_backdated_feed(
    db,
    batch_id: int,
    feed_day: date,
    amount_gram: float,
    hour_wib: int = 8,
    minute_wib: int = 0,
) -> FeedingLog:
    ts_utc = datetime(
        feed_day.year,
        feed_day.month,
        feed_day.day,
        hour_wib,
        minute_wib,
        tzinfo=WIB,
    ).astimezone(timezone.utc)
    log = FeedingLog(
        batch_id=batch_id,
        feed_date=feed_day,
        amount_gram=amount_gram,
        created_at=ts_utc,
    )
    db.add(log)
    return log


def add_relative_feed(
    db,
    batch_id: int,
    now_utc: datetime,
    hours_ago: float,
    amount_gram: float,
) -> FeedingLog:
    ts_utc = now_utc - timedelta(hours=hours_ago)
    log = FeedingLog(
        batch_id=batch_id,
        feed_date=ts_utc.astimezone(WIB).date(),
        amount_gram=amount_gram,
        created_at=ts_utc,
    )
    db.add(log)
    return log


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed realistic workshop demo data.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Replace existing batches, feeding logs, and harvest logs (preserves IoT sensor readings).",
    )
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    db = SessionLocal()
    try:
        seed_default_boxes(db)
        boxes = list(db.scalars(select(BiopondBox).order_by(BiopondBox.code.asc())))
        # Ensure default boxes are active so Boks 1..12 all appear neatly
        for box in boxes:
            if not box.is_active:
                box.is_active = True
        db.flush()

        box_by_code = {b.code: b for b in boxes}
        today = today_wib()
        now_utc = datetime.now(timezone.utc)

        # 1. Sensor readings (only seed if empty — NEVER overwrite real IoT readings)
        existing_sensor = db.scalar(select(SensorReading.id).limit(1))
        if existing_sensor is None:
            for i in range(6, -1, -1):
                ts = now_utc - timedelta(hours=i)
                if i == 0:
                    ts = now_utc - timedelta(minutes=2)
                    temp = 28.5
                    hum = 68.0
                else:
                    phase = (6 - i) / 6.0 * math.pi
                    temp = round(28.2 + 0.8 * math.sin(phase), 1)
                    hum = round(67.5 + 2.0 * math.sin(phase), 1)
                db.add(
                    SensorReading(
                        device_id="ESP32-DHT22-01",
                        temperature_c=temp,
                        humidity_pct=hum,
                        recorded_at=ts,
                    )
                )
            print("Seeded sample sensor readings (latest: 28.5 C, 68.0%, Online).")
        else:
            print("Existing IoT sensor readings preserved.")

        # 2. Optional reset of batches/feedings/harvests
        if args.reset:
            db.execute(delete(HarvestLog))
            db.execute(delete(FeedingLog))
            db.execute(delete(Batch))
            db.flush()
            print("Cleared previous batches, feeding logs, and harvest logs.")

        existing_batch = db.scalar(select(Batch.id).limit(1))
        if existing_batch is not None:
            print("Batches already exist; skipping. Run with --reset to re-seed.")
            db.commit()
            return

        # Compute a natural recent feeding amount for Boks 4 (H+12, 50g) so it lands in `soon` (~2h left)
        boks4_daily = daily_feed_need_gram(50.0, 12.0)  # ~1573 g/day -> ~65.5 g/hour
        # Feed 12h ago with ~14h worth of feed (rounded to practical 50g) -> ~2h remaining!
        boks4_recent_gram = float(round((boks4_daily * (14.2 / 24.0)) / 50.0) * 50)

        # Active boxes Boks 1..9 ordered chronologically from oldest (Siap Panen) to newest (Bibit Baru)
        # Boks 10..12 remain empty for live workshop practice ("Mulai Siklus")
        # Spec: (box_code, age_days, initial_larvae_gram, backdated_feeds[(days_ago, gram)], relative_feeds[(hours_ago, gram)])
        active_specs: list[
            tuple[str, int, float, list[tuple[int, float]], list[tuple[float, float]]]
        ] = [
            # Boks 1: H+19 -> Siap Panen (75g bibit)
            (
                "BOX-01",
                19,
                75.0,
                [
                    (17, 450.0),
                    (14, 900.0),
                    (11, 1500.0),
                    (8, 2000.0),
                    (6, 2200.0),
                    (4, 1800.0),
                ],
                [],
            ),
            # Boks 2: H+18 -> Siap Panen (50g bibit)
            (
                "BOX-02",
                18,
                50.0,
                [
                    (16, 300.0),
                    (13, 650.0),
                    (10, 1000.0),
                    (7, 1400.0),
                    (5, 1500.0),
                    (3, 1000.0),
                ],
                [],
            ),
            # Boks 3: H+14 (puncak nafsu makan) -> Perlu Makan Sekarang! (demo isi pakan)
            (
                "BOX-03",
                14,
                50.0,
                [
                    (12, 300.0),
                    (9, 650.0),
                    (6, 1000.0),
                    (3, 1400.0),
                    (1, 1200.0),
                ],
                [],
            ),
            # Boks 4: H+12 -> Sebentar Lagi Makan (~2 jam lagi, kuning)
            (
                "BOX-04",
                12,
                50.0,
                [
                    (10, 300.0),
                    (7, 650.0),
                    (4, 1100.0),
                    (2, 1300.0),
                ],
                [(12.0, boks4_recent_gram)],
            ),
            # Boks 5: H+10 -> Aman (baru makan pagi ini, cukup ~15 jam)
            (
                "BOX-05",
                10,
                75.0,
                [
                    (8, 450.0),
                    (5, 950.0),
                    (2, 1600.0),
                ],
                [(2.0, 1500.0)],
            ),
            # Boks 6: H+8 -> Perlu Makan Sekarang! (pakan kemarin sudah habis)
            (
                "BOX-06",
                8,
                50.0,
                [
                    (6, 300.0),
                    (4, 550.0),
                    (2, 850.0),
                ],
                [],
            ),
            # Boks 7: H+6 -> Aman (baru makan ~1.5 jam lalu, cukup sampai besok)
            (
                "BOX-07",
                6,
                50.0,
                [
                    (4, 300.0),
                    (2, 500.0),
                ],
                [(1.5, 800.0)],
            ),
            # Boks 8: H+4 -> Aman (fase awal akhir, cukup sampai besok)
            (
                "BOX-08",
                4,
                50.0,
                [(2, 300.0)],
                [(1.0, 500.0)],
            ),
            # Boks 9: H+2 -> Aman (bibit baru masuk kemarin, diberi pakan pagi ini)
            (
                "BOX-09",
                2,
                40.0,
                [],
                [(1.0, 250.0)],
            ),
        ]

        print("\nActive batches seeded (ordered Boks 1 -> Boks 9; Boks 10..12 empty):")
        for code, age_days, init_gram, backdated, relative in active_specs:
            box = box_by_code.get(code)
            if not box:
                continue
            start_d = today - timedelta(days=age_days - 1)
            batch = Batch(
                box_id=box.id,
                start_date=start_d,
                initial_larvae_gram=init_gram,
                status="active",
            )
            db.add(batch)
            db.flush()

            logs: list[FeedingLog] = []
            for days_ago, grams in backdated:
                feed_d = today - timedelta(days=days_ago)
                logs.append(add_backdated_feed(db, batch.id, feed_d, grams))
            for hours_ago, grams in relative:
                logs.append(add_relative_feed(db, batch.id, now_utc, hours_ago, grams))
            db.flush()

            pred = predict_feeding_schedule(start_d, init_gram, logs, current_utc=now_utc)
            print(
                f"  {box.name:<7} | H+{age_days:<2} | bibit {init_gram:4.0f}g | "
                f"status={pred.feed_status:<13} | sisa={pred.remaining_feed_gram}g | "
                f"next_h={pred.hours_until_next_feed}"
            )

        # 3. Historical completed harvests (Tab Panen)
        # Boks 12, 11, 10 were harvested recently (explaining why Rak D is currently empty & clean!)
        # Boks 9 finished an earlier cycle 16 days ago before starting its current H+2 cycle.
        harvest_specs: list[tuple[str, int, int, float, float, float]] = [
            # (box_code, harvested_days_ago, cycle_days, init_gram, maggot_kg, kasgot_kg)
            ("BOX-12", 3, 19, 75.0, 3.6, 4.8),
            ("BOX-11", 6, 18, 50.0, 2.4, 3.2),
            ("BOX-10", 10, 19, 50.0, 2.6, 3.5),
            ("BOX-09", 16, 18, 75.0, 3.4, 4.5),
        ]

        print("\nHarvest history seeded:")
        for code, h_days_ago, cycle_days, init_gram, maggot_kg, kasgot_kg in harvest_specs:
            box = box_by_code.get(code)
            if not box:
                continue
            h_date = today - timedelta(days=h_days_ago)
            s_date = h_date - timedelta(days=cycle_days - 1)
            hb = Batch(
                box_id=box.id,
                start_date=s_date,
                initial_larvae_gram=init_gram,
                status="harvested",
                harvest_date=h_date,
            )
            db.add(hb)
            db.flush()

            db.add(
                HarvestLog(
                    batch_id=hb.id,
                    harvest_date=h_date,
                    maggot_kg=maggot_kg,
                    kasgot_kg=kasgot_kg,
                )
            )
            print(
                f"  {box.name:<7} | panen {h_date} | maggot={maggot_kg:.1f} kg | kasgot={kasgot_kg:.1f} kg"
            )

        db.commit()
        print("\nDEMO_SEED_DONE")
    finally:
        db.close()


if __name__ == "__main__":
    main()
