from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

from app.models.sensor import SensorReading
from app.schemas.iot import SensorReadingResponse, SensorStatus

OFFLINE_THRESHOLD_MINUTES = 15.0


@dataclass(frozen=True)
class SensorEvaluation:
    status: Literal["optimal", "warning", "danger"]
    recommendations: list[str]


def evaluate_dht22(temperature_c: float, humidity_pct: float) -> SensorEvaluation:
    """Evaluate DHT22 temperature and humidity against MAGO-Monitor business rules."""
    severity_rank = 0  # 0 = optimal, 1 = warning, 2 = danger
    recommendations: list[str] = []

    if temperature_c > 32.0:
        severity_rank = max(severity_rank, 2)
        recommendations.append(
            f"Suhu bahaya ({temperature_c:.1f} C > 32 C): segera buka penutup jaring/ventilasi penuh dan aduk tipis media agar panas cepat keluar."
        )
    elif temperature_c > 30.0:
        severity_rank = max(severity_rank, 1)
        recommendations.append(
            f"Suhu panas ({temperature_c:.1f} C > 30 C): buka penutup jaring/ventilasi dan aduk tipis media."
        )
    elif temperature_c < 27.0:
        severity_rank = max(severity_rank, 1)
        recommendations.append(
            f"Suhu terlalu rendah ({temperature_c:.1f} C < 27 C): kurangi bukaan ventilasi agar suhu media tetap hangat di rentang 27-30 C."
        )

    if humidity_pct < 60.0:
        severity_rank = max(severity_rank, 1)
        recommendations.append(
            f"Media kering (kelembapan {humidity_pct:.1f}% < 60%): semprot air tipis atau tambah pakan sayur berair."
        )
    elif humidity_pct > 75.0:
        severity_rank = max(severity_rank, 1)
        recommendations.append(
            f"Media terlalu basah (kelembapan {humidity_pct:.1f}% > 75%): tambah dedak/serbuk kering dan kurangi sampah berkuah."
        )

    if severity_rank == 0:
        status: Literal["optimal", "warning", "danger"] = "optimal"
        if humidity_pct <= 70.0:
            recommendations.append(
                "Kondisi mikroklimat optimal (suhu 27-30 C, kelembapan 60-70%). Pertahankan ventilasi dan pola pemberian pakan saat ini."
            )
        else:
            recommendations.append(
                "Kondisi mikroklimat aman. Pantau kadar air media agar kelembapan tetap stabil di rentang 60-70%."
            )
    elif severity_rank == 1:
        status = "warning"
    else:
        status = "danger"

    return SensorEvaluation(status=status, recommendations=recommendations)


def build_latest_sensor_status(
    latest_reading: SensorReading | None,
    now: datetime | None = None,
) -> tuple[SensorReadingResponse | None, float | None, bool, SensorStatus, list[str]]:
    """Compute latest sensor reading status, offline flag, and recommendations."""
    current_time = now or datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)

    if latest_reading is None:
        return (
            None,
            None,
            True,
            "offline",
            ["Sensor Offline / Cek Wi-Fi. Belum ada data pembacaan dari perangkat ESP32."],
        )

    recorded_at = latest_reading.recorded_at
    if recorded_at.tzinfo is None:
        recorded_at = recorded_at.replace(tzinfo=timezone.utc)

    minutes_since_last = max(0.0, round((current_time - recorded_at).total_seconds() / 60.0, 2))
    is_offline = minutes_since_last > OFFLINE_THRESHOLD_MINUTES

    evaluation = evaluate_dht22(latest_reading.temperature_c, latest_reading.humidity_pct)
    recommendations = list(evaluation.recommendations)
    if is_offline:
        recommendations.insert(
            0,
            "Sensor Offline / Cek Wi-Fi — data terakhir tercatat lebih dari 15 menit yang lalu.",
        )

    return (
        SensorReadingResponse.model_validate(latest_reading),
        minutes_since_last,
        is_offline,
        evaluation.status,
        recommendations,
    )
