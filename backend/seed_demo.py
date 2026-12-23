r"""Seed realistic sample data for development and demo.

Usage (PowerShell):
  $env:DATABASE_URL="postgresql://..."
  .\.venv\Scripts\python.exe seed_demo.py
"""

from datetime import date, datetime, timedelta, timezone
import math

from sqlalchemy import select

import app.models  # noqa: F401
from app.database import Base, SessionLocal, engine, ensure_schema_columns
from app.models.biopond import Batch, BiopondBox, FeedingLog, HarvestLog
from app.models.sensor import SensorReading
from app.services.seeder import seed_default_boxes

WIB = timezone(timedelta(hours=7))


def today_wib() -> date:
    return datetime.now(WIB).date()


def main() -> None:
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns(engine)
    db = SessionLocal()
    try:
        seed_default_boxes(db)
        boxes = list(db.scalars(select(BiopondBox).order_by(BiopondBox.code.asc())))
        box_by_code = {b.code: b for b in boxes}
        today = today_wib()
        now_utc = datetime.now(timezone.utc)

        # 1. Sensor readings (latest ~2 min ago = Online & Aman)
        existing_sensor = db.scalar(select(SensorReading.id).limit(1))
        if existing_sensor is None:
            for i in range(6, -1, -1):
                ts = now_utc - timedelta(hours=i)
                if i == 0:
                    ts = now_utc - timedelta(minutes=2)
                    temp = 28.5
                    hum = 65.0
                else:
                    phase = (6 - i) / 6.0 * math.pi
                    temp = round(28.4 + 0.8 * math.sin(phase), 1)
                    hum = round(65.5 - 2.0 * math.sin(phase), 1)
                db.add(
                    SensorReading(
                        device_id="ESP32-DHT22-01",
                        temperature_c=temp,
                        humidity_pct=hum,
                        recorded_at=ts,
                    )
                )
            print("Seeded sensor readings (latest: 28.5 C, 65.0%, Online).")
        else:
            print("Sensor readings already exist; skipping.")

        # 2. Active batches with initial_larvae_gram + varied feeding times
        existing_batch = db.scalar(select(Batch.id).limit(1))
        harvested_batches: list[tuple[Batch, float, float]] = []
        if existing_batch is None:
            # (box_code, age_days, initial_larvae_gram, feeds: list[(hours_ago, amount_gram)])
            active_specs: list[tuple[str, int, float, list[tuple[float, float]]]] = [
                # Recently fed: ok for several hours
                ("BOX-01", 3, 50.0, [(2.0, 300.0)]),
                # Fed 3 hours ago with 750g on H+7 (~910g/day) -> ~16 hours remaining
                ("BOX-02", 7, 50.0, [(26.0, 600.0), (3.0, 750.0)]),
                # Fed yesterday morning -> depleted, needs_feed now!
                ("BOX-03", 11, 50.0, [(30.0, 1000.0)]),
                # Harvest ready (H+18)
                ("BOX-04", 18, 50.0, [(48.0, 1200.0), (24.0, 800.0)]),
                # Harvest ready (H+21)
                ("BOX-05", 21, 75.0, [(72.0, 1500.0), (48.0, 1000.0)]),
                # Brand new H+1, not fed yet -> needs_feed!
                ("BOX-06", 1, 40.0, []),
                # H+10, fed 1 hour ago with 1500g -> Besok!
                ("BOX-07", 10, 50.0, [(24.0, 1200.0), (1.0, 1500.0)]),
                # H+14 peak appetite, fed 22h ago with 1000g -> depleted, needs_feed!
                ("BOX-08", 14, 50.0, [(22.0, 1000.0)]),
            ]
            for code, age_days, init_gram, feeds in active_specs:
                box = box_by_code.get(code)
                if not box:
                    continue
                batch = Batch(
                    box_id=box.id,
                    start_date=today - timedelta(days=age_days - 1),
                    initial_larvae_gram=init_gram,
                    status="active",
                )
                db.add(batch)
                db.flush()
                for hours_ago, grams in feeds:
                    feed_ts = now_utc - timedelta(hours=hours_ago)
                    db.add(
                        FeedingLog(
                            batch_id=batch.id,
                            feed_date=feed_ts.astimezone(WIB).date(),
                            amount_gram=grams,
                            created_at=feed_ts,
                        )
                    )

            # 2 completed harvested cycles for history on Tab Panen
            if "BOX-09" in box_by_code:
                hb1 = Batch(
                    box_id=box_by_code["BOX-09"].id,
                    start_date=today - timedelta(days=23),
                    initial_larvae_gram=50.0,
                    status="harvested",
                    harvest_date=today - timedelta(days=3),
                )
                db.add(hb1)
                db.flush()
                harvested_batches.append((hb1, 2.2, 3.0))

            if "BOX-10" in box_by_code:
                hb2 = Batch(
                    box_id=box_by_code["BOX-10"].id,
                    start_date=today - timedelta(days=29),
                    initial_larvae_gram=75.0,
                    status="harvested",
                    harvest_date=today - timedelta(days=8),
                )
                db.add(hb2)
                db.flush()
                harvested_batches.append((hb2, 3.1, 4.0))

            print("Seeded 8 active batches + 2 harvested batches with feeding logs.")
        else:
            print("Batches already exist; skipping.")

        # 3. Harvest logs
        existing_harvest = db.scalar(select(HarvestLog.id).limit(1))
        if existing_harvest is None and harvested_batches:
            for batch, maggot_kg, kasgot_kg in harvested_batches:
                db.add(
                    HarvestLog(
                        batch_id=batch.id,
                        harvest_date=batch.harvest_date or today,
                        maggot_kg=maggot_kg,
                        kasgot_kg=kasgot_kg,
                    )
                )
            print("Seeded 2 harvest logs.")
        else:
            print("Harvest logs already exist or none to seed; skipping.")

        db.commit()
        print("DEMO_SEED_DONE")
    finally:
        db.close()


if __name__ == "__main__":
    main()
