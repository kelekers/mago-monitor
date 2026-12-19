from dataclasses import dataclass
from datetime import date

from app.models.biopond import Batch
from app.models.operations import HarvestRoastLog
from app.schemas.batch import BatchPhase, ReminderItem


@dataclass(frozen=True)
class BatchCycleInfo:
    age_days: int
    phase: BatchPhase
    reminder_text: str


def calculate_batch_cycle(start_date: date, today: date | None = None) -> BatchCycleInfo:
    """Calculate BSF batch age (day 1 starts on start_date), phase, and Indonesian reminder."""
    reference_date = today or date.today()
    raw_age_days = (reference_date - start_date).days + 1

    if raw_age_days < 1:
        return BatchCycleInfo(
            age_days=0,
            phase="hatchery",
            reminder_text=f"Batch dijadwalkan mulai pada {start_date.isoformat()}.",
        )

    age_days = raw_age_days

    if age_days <= 4:
        phase: BatchPhase = "hatchery"
        if age_days == 4:
            reminder_text = (
                "Hari ke-4 (Penetasan): Waktunya pindah larva dari penetasan ke Magobox."
            )
        else:
            reminder_text = (
                f"Hari ke-{age_days} (Penetasan): Pantau penetasan telur BSF dan siapkan pindah ke Magobox pada Hari ke-4."
            )
    elif age_days <= 17:
        phase = "feeding"
        reminder_text = (
            f"Hari ke-{age_days} (Pembesaran): Berikan pakan sampah organik rutin dan jaga kelembapan media."
        )
    elif age_days <= 21:
        phase = "harvest_ready"
        reminder_text = (
            f"Hari ke-{age_days} (Siap Panen): Puncak protein! Segera panen sebelum menjadi pupa hitam & sisihkan 10% prepupa ke kandang kawin."
        )
    else:
        phase = "overdue"
        reminder_text = (
            f"Hari ke-{age_days} (Lewat Jadwal Panen): Segera panen boks ini agar larva tidak seluruhnya berubah menjadi pupa hitam."
        )

    return BatchCycleInfo(
        age_days=age_days,
        phase=phase,
        reminder_text=reminder_text,
    )


def build_active_reminders(
    active_batches: list[Batch],
    today: date | None = None,
    kasgot_logs: list[HarvestRoastLog] | None = None,
) -> list[ReminderItem]:
    """Return prioritized reminders for active batches and maturing Kasgot logs."""
    reference_date = today or date.today()
    reminders: list[ReminderItem] = []

    for batch in active_batches:
        cycle = calculate_batch_cycle(batch.start_date, today=reference_date)

        if cycle.phase == "overdue":
            priority = 1
            severity = "danger"
            category = "overdue"
        elif cycle.phase == "harvest_ready":
            priority = 2
            severity = "warning"
            category = "harvest_ready"
        elif cycle.phase == "hatchery" and cycle.age_days == 4:
            priority = 3
            severity = "info"
            category = "hatchery_transfer"
        else:
            continue

        reminders.append(
            ReminderItem(
                priority=priority,
                severity=severity,
                category=category,
                batch_id=batch.id,
                box_id=batch.box.id,
                box_code=batch.box.code,
                box_name=batch.box.name,
                rack_group=batch.box.rack_group,
                start_date=batch.start_date,
                age_days=cycle.age_days,
                phase=cycle.phase,
                reminder_text=cycle.reminder_text,
            )
        )

    for log in kasgot_logs or []:
        if log.kasgot_ready_date is None or log.kasgot_ready_date < reference_date:
            continue
        days_remaining = (log.kasgot_ready_date - reference_date).days
        maturation_day = max(1, (reference_date - log.harvest_date).days + 1)
        box = log.batch.box
        if days_remaining == 0:
            kasgot_text = (
                f"Pematangan Kasgot ({log.kasgot_kg:g} kg): Hari ini ({log.kasgot_ready_date.isoformat()}) Kasgot siap dipanen/dikemas."
            )
        else:
            kasgot_text = (
                f"Pematangan Kasgot Hari ke-{maturation_day} ({log.kasgot_kg:g} kg): "
                f"Lakukan pembalikan/aerasi residu Kasgot (siap {days_remaining} hari lagi, {log.kasgot_ready_date.isoformat()})."
            )

        reminders.append(
            ReminderItem(
                priority=4,
                severity="info",
                category="kasgot_maturation",
                batch_id=log.batch_id,
                box_id=box.id,
                box_code=box.code,
                box_name=box.name,
                rack_group=box.rack_group,
                start_date=log.harvest_date,
                age_days=maturation_day,
                phase="kasgot",
                reminder_text=kasgot_text,
                kasgot_ready_date=log.kasgot_ready_date,
            )
        )

    reminders.sort(key=lambda item: (item.priority, -item.age_days, item.box_code))
    return reminders
