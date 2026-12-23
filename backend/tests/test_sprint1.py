from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker

import app.main as main_module
from app.config import settings
from app.database import get_db
from app.services.batch_service import daily_feed_need_gram, today_wib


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


def test_core_tables_and_default_12_boxes_seeded(client):
    test_client, test_engine = client

    table_names = set(inspect(test_engine).get_table_names())
    expected_tables = {
        "biopond_boxes",
        "batches",
        "feeding_logs",
        "harvest_logs",
        "sensor_readings",
    }
    assert table_names == expected_tables

    health = test_client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["active_boxes"] == 12

    boxes_resp = test_client.get("/api/boxes")
    assert boxes_resp.status_code == 200
    boxes = boxes_resp.json()
    assert len(boxes) == 12
    assert boxes[0]["code"] == "BOX-01"
    assert boxes[-1]["code"] == "BOX-12"


def test_add_box_auto_code_and_soft_disable(client):
    test_client, _ = client

    auto_resp = test_client.post("/api/boxes", json={"name": "Boks 13"})
    assert auto_resp.status_code == 201
    box_13 = auto_resp.json()
    assert box_13["code"] == "BOX-13"
    assert box_13["name"] == "Boks 13"

    dup_resp = test_client.post(
        "/api/boxes",
        json={"code": "box-13", "name": "Duplikat"},
    )
    assert dup_resp.status_code == 400

    patch_resp = test_client.patch(
        f"/api/boxes/{box_13['id']}",
        json={"is_active": False, "name": "Boks 13 Lama"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["is_active"] is False
    assert len(test_client.get("/api/boxes").json()) == 12


def test_bsf_feeding_formula_growth_and_scaling():
    # Appetite rises with age H+1 -> H+14 (instar growth), then tapers toward prepupa
    day1 = daily_feed_need_gram(50.0, 1.0)
    day7 = daily_feed_need_gram(50.0, 7.0)
    day13 = daily_feed_need_gram(50.0, 13.0)
    day17 = daily_feed_need_gram(50.0, 17.0)

    assert day1 < day7 < day13
    assert day17 < day13

    # Scales proportionally with initial larvae weight
    double_day7 = daily_feed_need_gram(100.0, 7.0)
    assert abs(double_day7 - (2.0 * day7)) <= 0.2


def test_batches_feeding_prediction_and_harvest_lifecycle(client):
    test_client, _ = client
    boxes = test_client.get("/api/boxes").json()
    today = today_wib()

    # Start batch on BOX-01 (H+7, 50g initial larvae)
    r1 = test_client.post(
        "/api/batches",
        json={
            "box_id": boxes[0]["id"],
            "start_date": (today - timedelta(days=6)).isoformat(),
            "initial_larvae_gram": 50.0,
        },
    )
    assert r1.status_code == 201
    batch = r1.json()
    assert batch["age_days"] == 7
    assert batch["initial_larvae_gram"] == 50.0
    assert batch["prediction"]["feed_status"] == "needs_feed"
    assert batch["prediction"]["daily_need_gram"] > 700
    assert batch["prediction"]["recommended_feed_gram"] >= 700

    # Feed 500g now -> remaining > 0 and next feed predicted hours ahead
    f1 = test_client.post(
        f"/api/batches/{batch['id']}/feedings",
        json={"amount_gram": 500},
    )
    assert f1.status_code == 201

    box1_after_500 = next(
        b for b in test_client.get("/api/boxes").json() if b["id"] == boxes[0]["id"]
    )
    pred_500 = box1_after_500["active_batch"]["prediction"]
    assert pred_500["feed_status"] == "ok"
    assert pred_500["hours_until_next_feed"] > 8.0
    assert pred_500["next_feed_at"] is not None

    # Adding another 500g pushes next feed further into the future
    f2 = test_client.post(
        f"/api/batches/{batch['id']}/feedings",
        json={"amount_gram": 500},
    )
    assert f2.status_code == 201

    box1_after_1000 = next(
        b for b in test_client.get("/api/boxes").json() if b["id"] == boxes[0]["id"]
    )
    pred_1000 = box1_after_1000["active_batch"]["prediction"]
    assert pred_1000["hours_until_next_feed"] > pred_500["hours_until_next_feed"]

    # Delete second feeding entry
    assert (
        test_client.delete(
            f"/api/batches/{batch['id']}/feedings/{f2.json()['id']}"
        ).status_code
        == 204
    )

    # Record end-of-cycle harvest -> automatically empties BOX-01
    h1 = test_client.post(
        "/api/harvests",
        json={
            "batch_id": batch["id"],
            "maggot_kg": 2.4,
            "kasgot_kg": 3.0,
        },
    )
    assert h1.status_code == 201
    h_data = h1.json()
    assert h_data["box_name"] == "Boks 1"
    assert h_data["maggot_kg"] == 2.4
    assert h_data["kasgot_kg"] == 3.0
    assert h_data["total_feed_gram"] == 500.0

    # Verify box is now empty and harvest appears in GET /api/harvests
    box1_final = next(
        b for b in test_client.get("/api/boxes").json() if b["id"] == boxes[0]["id"]
    )
    assert box1_final["active_batch"] is None

    harvests = test_client.get("/api/harvests").json()
    assert harvests["summary"]["total_maggot_kg"] == 2.4
    assert harvests["summary"]["total_kasgot_kg"] == 3.0
    assert harvests["summary"]["total_count"] == 1

    # Delete harvest entry
    assert test_client.delete(f"/api/harvests/{h_data['id']}").status_code == 204
    assert test_client.get("/api/harvests").json()["summary"]["total_count"] == 0


def test_harvest_ready_batch_prediction_and_removed_endpoints(client):
    test_client, _ = client
    boxes = test_client.get("/api/boxes").json()
    today = today_wib()

    r_ready = test_client.post(
        "/api/batches",
        json={
            "box_id": boxes[1]["id"],
            "start_date": (today - timedelta(days=18)).isoformat(),
            "initial_larvae_gram": 60.0,
        },
    )
    assert r_ready.status_code == 201
    assert r_ready.json()["prediction"]["feed_status"] == "harvest_ready"

    for path in (
        "/api/cash",
        "/api/k3",
        "/api/waste",
        "/api/pond-trials",
        "/api/pickets",
        "/api/reports/summary",
        "/api/reminders",
    ):
        assert test_client.get(path).status_code == 404


def test_iot_dht22_auth_and_recommendations(client):
    test_client, _ = client

    initial_latest = test_client.get("/api/iot/latest")
    assert initial_latest.status_code == 200
    assert initial_latest.json()["is_offline"] is True

    assert (
        test_client.post(
            "/api/iot/dht22",
            headers={"X-API-Key": "salah-key"},
            json={"device_id": "esp32-01", "temperature_c": 29.0, "humidity_pct": 65.0},
        ).status_code
        == 401
    )

    ok_opt = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": settings.IOT_API_KEY},
        json={"device_id": "esp32-01", "temperature_c": 28.5, "humidity_pct": 65.0},
    )
    assert ok_opt.status_code == 201
    assert ok_opt.json()["status"] == "optimal"

    ok_hot = test_client.post(
        "/api/iot/dht22",
        headers={"X-API-Key": settings.IOT_API_KEY},
        json={"device_id": "esp32-01", "temperature_c": 33.5, "humidity_pct": 65.0},
    )
    assert ok_hot.status_code == 201
    assert ok_hot.json()["status"] == "danger"
    assert any("ventilasi" in rec.lower() for rec in ok_hot.json()["recommendations"])

    latest = test_client.get("/api/iot/latest").json()
    assert latest["is_offline"] is False
    assert latest["status"] == "danger"
    assert latest["reading"]["temperature_c"] == 33.5
    assert isinstance(datetime.fromisoformat(latest["reading"]["recorded_at"]), datetime)
