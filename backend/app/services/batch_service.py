from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
import math

from app.models.biopond import FeedingLog
from app.schemas.batch import BatchPhase, FeedStatus, FeedingPredictionSchema

WIB = timezone(timedelta(hours=7))

# Biological constants (Eawag-Sandec & Indonesian 5-DOL baby maggot biopond reference):
# - 1 gram of 5-DOL baby maggot (field-weighed) ≈ 250 larvae (~4 mg/larva).
# - Peak wet organic feed intake ≈ 140 mg/larva/day around H+12..14 (instar 5).
# - Cumulative intake H+1..H+17 ≈ 1.32 g wet organic waste / larva (~10-14 kg per 10,000 larvae).
LARVAE_PER_GRAM_INITIAL = 250.0
MAX_DAILY_INTAKE_MG = 140.0
MAX_FORECAST_HOURS = 168  # cap forward projection at 7 days


def today_wib() -> date:
    return datetime.now(WIB).date()


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class BatchCycleInfo:
    age_days: int
    phase: BatchPhase


@dataclass(frozen=True)
class FeedingSummary:
    total_feed_gram: float
    today_feed_gram: float
    last_feed_gram: float | None
    last_fed_at: datetime | None
    feed_count: int


def calculate_batch_cycle(start_date: date, today: date | None = None) -> BatchCycleInfo:
    """Calculate BSF batch age (H+1 starts on start_date) and biological phase."""
    reference_date = today or today_wib()
    raw_age_days = (reference_date - start_date).days + 1

    if raw_age_days < 1:
        return BatchCycleInfo(age_days=0, phase="hatchery")

    if raw_age_days <= 4:
        phase: BatchPhase = "hatchery"
    elif raw_age_days <= 17:
        phase = "feeding"
    elif raw_age_days <= 21:
        phase = "harvest_ready"
    else:
        phase = "overdue"

    return BatchCycleInfo(age_days=raw_age_days, phase=phase)


def daily_intake_mg_per_larva(day: float) -> float:
    """Wet organic feed consumption (mg/larva/day) as a smooth function of cycle day (H+d).

    - Sigmoid growth captures rapidly rising appetite from 5-DOL entry (H+1) through instar 5 peak (H+12..14).
    - Prepupal taper reduces appetite after H+14 as larvae mature toward harvest (H+18+).
    """
    d = max(1.0, day)
    growth = MAX_DAILY_INTAKE_MG / (1.0 + math.exp(-0.42 * (d - 6.8)))
    if d <= 14.0:
        taper = 1.0
    else:
        taper = 1.0 / (1.0 + math.exp(0.95 * (d - 16.5)))
    return growth * taper


def daily_feed_need_gram(initial_larvae_gram: float, day: float) -> float:
    """Predicted daily wet organic waste requirement (gram/day) for a box at cycle day d."""
    if initial_larvae_gram <= 0:
        return 0.0
    larvae_count = initial_larvae_gram * LARVAE_PER_GRAM_INITIAL
    return round((larvae_count * daily_intake_mg_per_larva(day)) / 1000.0, 1)


def _round_practical_gram(value: float) -> float:
    """Round suggested feeding portion to practical 50 g increments (min 50 g)."""
    if value <= 0:
        return 0.0
    return float(max(50, int(round(value / 50.0) * 50)))


def _batch_start_utc(start_date: date) -> datetime:
    """Treat start_date as beginning at 06:00 WIB for continuous age integration."""
    return datetime(
        start_date.year,
        start_date.month,
        start_date.day,
        6,
        0,
        tzinfo=WIB,
    ).astimezone(timezone.utc)


def _effective_feed_time_utc(log: FeedingLog) -> datetime:
    """Use exact created_at when fed today WIB; otherwise default backdated logs to 08:00 WIB."""
    created = log.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    if log.feed_date == created.astimezone(WIB).date():
        return created
    return datetime(
        log.feed_date.year,
        log.feed_date.month,
        log.feed_date.day,
        8,
        0,
        tzinfo=WIB,
    ).astimezone(timezone.utc)


def _continuous_day(at_utc: datetime, batch_start: datetime) -> float:
    elapsed_days = (at_utc - batch_start).total_seconds() / 86400.0
    return max(1.0, elapsed_days + 1.0)


def _consume_grams(
    start_utc: datetime,
    end_utc: datetime,
    initial_larvae_gram: float,
    batch_start: datetime,
) -> float:
    """Integrate feed consumed (grams) over [start_utc, end_utc] in <=1h steps."""
    total_hours = (end_utc - start_utc).total_seconds() / 3600.0
    if total_hours <= 0 or initial_larvae_gram <= 0:
        return 0.0

    steps = max(1, int(math.ceil(total_hours)))
    step_h = total_hours / steps
    consumed = 0.0
    for i in range(steps):
        mid_utc = start_utc + timedelta(hours=(i + 0.5) * step_h)
        d_mid = _continuous_day(mid_utc, batch_start)
        hourly_rate = daily_feed_need_gram(initial_larvae_gram, d_mid) / 24.0
        consumed += hourly_rate * step_h
    return consumed


def summarize_feedings(
    logs: list[FeedingLog],
    today: date | None = None,
) -> FeedingSummary:
    """Aggregate feeding log totals and latest feeding entry."""
    reference_date = today or today_wib()
    if not logs:
        return FeedingSummary(
            total_feed_gram=0.0,
            today_feed_gram=0.0,
            last_feed_gram=None,
            last_fed_at=None,
            feed_count=0,
        )

    total = round(sum(item.amount_gram for item in logs), 1)
    today_total = round(
        sum(item.amount_gram for item in logs if item.feed_date == reference_date),
        1,
    )
    latest_log = max(logs, key=lambda item: (_effective_feed_time_utc(item), item.id))
    return FeedingSummary(
        total_feed_gram=total,
        today_feed_gram=today_total,
        last_feed_gram=round(latest_log.amount_gram, 1),
        last_fed_at=_effective_feed_time_utc(latest_log),
        feed_count=len(logs),
    )


def predict_feeding_schedule(
    start_date: date,
    initial_larvae_gram: float | None,
    logs: list[FeedingLog],
    current_utc: datetime | None = None,
) -> FeedingPredictionSchema:
    """Predict daily feed requirement, remaining feed, and when the box needs food again."""
    now = current_utc or now_utc()
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    today = now.astimezone(WIB).date()
    cycle = calculate_batch_cycle(start_date, today=today)

    if cycle.phase in ("harvest_ready", "overdue"):
        return FeedingPredictionSchema(
            daily_need_gram=0.0,
            recommended_feed_gram=0.0,
            remaining_feed_gram=0.0,
            hours_until_next_feed=None,
            next_feed_at=None,
            feed_status="harvest_ready",
        )

    if initial_larvae_gram is None or initial_larvae_gram <= 0:
        return FeedingPredictionSchema(
            daily_need_gram=None,
            recommended_feed_gram=None,
            remaining_feed_gram=None,
            hours_until_next_feed=None,
            next_feed_at=None,
            feed_status="no_weight",
        )

    batch_start = _batch_start_utc(start_date)
    daily_need = daily_feed_need_gram(initial_larvae_gram, float(cycle.age_days))
    recommended = _round_practical_gram(daily_need)

    # Simulate remaining feed balance chronologically across all feeding logs up to `now`.
    timed_logs = sorted(
        ((_effective_feed_time_utc(item), item.id, item.amount_gram) for item in logs),
        key=lambda row: (row[0], row[1]),
    )

    remaining = 0.0
    cursor: datetime | None = None
    for feed_time, _log_id, grams in timed_logs:
        effective_t = min(feed_time, now)
        if cursor is not None and effective_t > cursor:
            used = _consume_grams(cursor, effective_t, initial_larvae_gram, batch_start)
            remaining = max(0.0, remaining - used)
        remaining += grams
        cursor = effective_t

    if cursor is not None and now > cursor:
        used = _consume_grams(cursor, now, initial_larvae_gram, batch_start)
        remaining = max(0.0, remaining - used)

    remaining_rounded = round(max(0.0, remaining), 1)

    if remaining <= 1.0:
        return FeedingPredictionSchema(
            daily_need_gram=daily_need,
            recommended_feed_gram=recommended,
            remaining_feed_gram=0.0,
            hours_until_next_feed=0.0,
            next_feed_at=now,
            feed_status="needs_feed",
        )

    # Integrate forward hour-by-hour accounting for rising daily appetite with H+.
    rem = remaining
    hours_elapsed = 0.0
    for hour_idx in range(MAX_FORECAST_HOURS):
        mid_utc = now + timedelta(hours=hour_idx + 0.5)
        d_mid = _continuous_day(mid_utc, batch_start)
        hourly_rate = daily_feed_need_gram(initial_larvae_gram, d_mid) / 24.0
        if hourly_rate <= 0.1:
            hours_elapsed = float(MAX_FORECAST_HOURS)
            break
        if rem <= hourly_rate:
            hours_elapsed += rem / hourly_rate
            rem = 0.0
            break
        rem -= hourly_rate
        hours_elapsed += 1.0

    hours_rounded = round(hours_elapsed, 1)
    next_feed_at = now + timedelta(hours=hours_elapsed)
    feed_status: FeedStatus = "soon" if hours_rounded <= 3.0 else "ok"

    return FeedingPredictionSchema(
        daily_need_gram=daily_need,
        recommended_feed_gram=recommended,
        remaining_feed_gram=remaining_rounded,
        hours_until_next_feed=hours_rounded,
        next_feed_at=next_feed_at,
        feed_status=feed_status,
    )
