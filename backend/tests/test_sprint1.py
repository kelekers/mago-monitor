from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker

import app.main as main_module
from app.config import settings
from app.database import Base, get_db


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_mago_monitor.db"
    test_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine,
        class_=Session,
    )

    monkeypatch.setattr(main_module, "engine", test_engine)
    monkeypatch.setattr(main_module, "SessionLocal", TestingSessionLocal)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main_module.app.dependency_overrides[get_db] = override_get_db

    try:
        with TestClient(main_module.app) as test_client:
            yield test_client, test_engine
    finally:
        main_module.app.dependency_overrides.clear()
        test_engine.dispose()


def test_all_nine_tables_and_default_12_boxes_seeded(client):
    test_client, test_engine = client

    table_names = set(inspect(test_engine).get_table_names())
    expected_tables = {
        "biopond_boxes",
        "batches",
        "sensor_readings",
        "waste_logs",
        "harvest_roast_logs",
        "pond_trials",
        "cash_transactions",
        "picket_schedules",
        "k3_checklists",
    }
    assert expected_tables.issubset(table_names)

    health = test_client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["active_boxes"] == 12

    boxes_resp = test_client.get("/api/boxes")
    assert boxes_resp.status_code == 200
    boxes = boxes_resp.json()
    assert len(boxes) == 12
    assert boxes[0]["code"] == "BOX-01"
    assert boxes[0]["rack_group"] == "Rak A"
    assert boxes[-1]["code"] == "BOX-12"
    assert boxes[-1]["rack_group"] == "Rak D"


def test_add_13th_box_and_soft_disable(client):
    test_client, _ = client

    create_resp = test_client.post(
        "/api/boxes",
        json={"code": "BOX-13", "name": "Boks 13", "rack_group": "Rak E"},
    )
    assert create_resp.status_code == 201
    box_13 = create_resp.json()
    assert box_13["code"] == "BOX-13"
    assert box_13["is_active"] is True

    dup_resp = test_client.post(
        "/api/boxes",
        json={"code": "box-13", "name": "Duplikat", "rack_group": "Rak E"},
    )
    assert dup_resp.status_code == 400

    all_active = test_client.get("/api/boxes").json()
    assert len(all_active) == 13

    patch_resp = test_client.patch(
        f"/api/boxes/{box_13['id']}",
        json={"is_active": False, "name": "Boks 13 (Perbaikan)"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["is_active"] is False

    active_only = test_client.get("/api/boxes").json()
    assert len(active_only) == 12

    with_inactive = test_client.get("/api/boxes?include_inactive=true").json()
    assert len(with_inactive) == 13


def test_batches_and_prioritized_reminders(client):
    test_client, _ = client
    boxes = test_client.get("/api/boxes").json()
    today = date.today()

    # Overdue batch (age 23 days) on BOX-01
    r1 = test_client.post(
        "/api/batches",
        json={"box_id": boxes[0]["id"], "start_date": (today - timedelta(days=22)).isoformat(), "egg_gram": 10.0},
    )
    assert r1.status_code == 201
    assert r1.json()["phase"] == "overdue"
    assert r1.json()["age_days"] == 23

    # Duplicate active batch on same box must fail with 400
    dup = test_client.post(
        "/api/batches",
        json={"box_id": boxes[0]["id"], "start_date": today.isoformat()},
    )
    assert dup.status_code == 400

    # Harvest ready batch (age 19 days) on BOX-02
    r2 = test_client.post(
        "/api/batches",
        json={"box_id": boxes[1]["id"], "start_date": (today - timedelta(days=18)).isoformat()},
    )
    assert r2.status_code == 201
    assert r2.json()["phase"] == "harvest_ready"

    # Hatchery day 4 batch on BOX-03
    r3 = test_client.post(
        "/api/batches",
        json={"box_id": boxes[2]["id"], "start_date": (today - timedelta(days=3)).isoformat()},
    )
    assert r3.status_code == 201
    assert r3.json()["phase"] == "hatchery"
    assert r3.json()["age_days"] == 4

    # Feeding day 10 batch on BOX-04 (should not appear in urgent reminders)
    r4 = test_client.post(
        "/api/batches",
        json={"box_id": boxes[3]["id"], "start_date": (today - timedelta(days=9)).isoformat()},
    )
    assert r4.status_code == 201
    assert r4.json()["phase"] == "feeding"

    reminders_resp = test_client.get("/api/reminders")
    assert reminders_resp.status_code == 200
    reminders = reminders_resp.json()
    assert [item["category"] for item in reminders] == [
        "overdue",
        "harvest_ready",
        "hatchery_transfer",
    ]

    # Harvest batch on BOX-01
    harvest_resp = test_client.patch(
        f"/api/batches/{r1.json()['id']}",
        json={"status": "harvested", "notes": "Panen selesai"},
    )
    assert harvest_resp.status_code == 200
    assert harvest_resp.json()["status"] == "harvested"
    assert harvest_resp.json()["harvest_date"] is not None


def test_iot_dht22_auth_and_recommendations(client):
    test_client, _ = client

    # Before any readings -> offline
    initial_latest = test_client.get("/api/iot/latest")
    assert initial_latest.status_code == 200
    assert initial_latest.json()["is_offline"] is True
    assert initial_latest.json()["reading"] is None

    # Wrong API key -> 401
    bad_key = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": "salah-key"},
        json={"device_id": "esp32-01", "temperature_c": 29.0, "humidity_pct": 65.0},
    )
    assert bad_key.status_code == 401

    # Missing API key -> 401
    no_key = test_client.post(
        "/api/iot/dht22",
        json={"device_id": "esp32-01", "temperature_c": 29.0, "humidity_pct": 65.0},
    )
    assert no_key.status_code == 401

    # Valid API key with optimal values
    ok_opt = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": settings.IOT_API_KEY},
        json={"device_id": "esp32-01", "temperature_c": 28.5, "humidity_pct": 65.0},
    )
    assert ok_opt.status_code == 201
    assert ok_opt.json()["status"] == "optimal"

    # Valid API key with danger high temperature 33.5 C
    ok_hot = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": settings.IOT_API_KEY},
        json={"device_id": "esp32-01", "temperature_c": 33.5, "humidity_pct": 65.0},
    )
    assert ok_hot.status_code == 201
    assert ok_hot.json()["status"] == "danger"
    assert any("ventilasi" in rec.lower() for rec in ok_hot.json()["recommendations"])

    # Latest reading reflects 33.5 C danger status & not offline
    latest = test_client.get("/api/iot/latest")
    assert latest.status_code == 200
    latest_data = latest.json()
    assert latest_data["is_offline"] is False
    assert latest_data["status"] == "danger"
    assert latest_data["reading"]["temperature_c"] == 33.5
    assert any("ventilasi" in rec.lower() for rec in latest_data["recommendations"])

    # History returns ascending points
    history = test_client.get("/api/iot/history?hours=24")
    assert history.status_code == 200
    history_data = history.json()
    assert history_data["count"] == 2
    assert history_data["points"][0]["temperature_c"] == 28.5
    assert history_data["points"][1]["temperature_c"] == 33.5

    # Out of range payload -> 422
    invalid_range = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": settings.IOT_API_KEY},
        json={"device_id": "esp32-01", "temperature_c": 95.0, "humidity_pct": 65.0},
    )
    assert invalid_range.status_code == 422
