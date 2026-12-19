from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

import app.main as main_module
import app.routers.pickets as pickets_router_module
from app.database import get_db
from app.models.operations import HarvestRoastLog

WIB = timezone(timedelta(hours=7))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sprint3.db"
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
            yield test_client, TestingSessionLocal
    finally:
        main_module.app.dependency_overrides.clear()
        test_engine.dispose()


def test_picket_crud_ordering_and_filters(client):
    test_client, _ = client

    # Create pickets out of order to verify Monday -> Sunday sorting
    entries = [
        {"day_of_week": "Minggu", "pic_name": "Pak Asep", "shift_type": "libur"},
        {"day_of_week": "Rabu", "pic_name": "Bu Siti", "shift_type": "sekolah"},
        {"day_of_week": "senin", "pic_name": "Kang Dedi", "shift_type": "sekolah"},
        {"day_of_week": "Senin", "pic_name": "Teh Rina", "shift_type": "libur"},
    ]
    created_ids: list[int] = []
    for entry in entries:
        resp = test_client.post("/api/pickets", json=entry)
        assert resp.status_code == 201
        created_ids.append(resp.json()["id"])

    # List all active with empty shift_type query param
    list_resp = test_client.get("/api/pickets?shift_type=&include_inactive=false")
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert [(i["day_of_week"], i["shift_type"], i["pic_name"]) for i in items] == [
        ("Senin", "sekolah", "Kang Dedi"),
        ("Senin", "libur", "Teh Rina"),
        ("Rabu", "sekolah", "Bu Siti"),
        ("Minggu", "libur", "Pak Asep"),
    ]

    # Filter by shift_type=sekolah
    sekolah_resp = test_client.get("/api/pickets?shift_type=sekolah")
    assert sekolah_resp.status_code == 200
    assert [i["pic_name"] for i in sekolah_resp.json()] == ["Kang Dedi", "Bu Siti"]

    # Update picket (change name & deactivate)
    patch_resp = test_client.patch(
        f"/api/pickets/{created_ids[1]}",
        json={"pic_name": "Bu Siti Rahma", "day_of_week": "Kamis", "is_active": False},
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["pic_name"] == "Bu Siti Rahma"
    assert updated["day_of_week"] == "Kamis"
    assert updated["is_active"] is False

    # Inactive hidden by default, shown when include_inactive=true
    assert len(test_client.get("/api/pickets").json()) == 3
    assert len(test_client.get("/api/pickets?include_inactive=true").json()) == 4

    # Delete picket
    del_resp = test_client.delete(f"/api/pickets/{created_ids[0]}")
    assert del_resp.status_code == 204
    assert len(test_client.get("/api/pickets?include_inactive=true").json()) == 3

    # Deleting non-existent returns 404
    not_found = test_client.delete(f"/api/pickets/{created_ids[0]}")
    assert not_found.status_code == 404


def test_picket_today_uses_wib_day(client, monkeypatch: pytest.MonkeyPatch):
    test_client, _ = client

    # 2026-12-19 is a Saturday (Sabtu) in WIB
    fixed_wib = datetime(2026, 12, 19, 10, 0, 0, tzinfo=WIB)
    monkeypatch.setattr(pickets_router_module, "_now_wib", lambda: fixed_wib)

    test_client.post(
        "/api/pickets",
        json={"day_of_week": "Sabtu", "pic_name": "Siswa Piket 1", "shift_type": "sekolah"},
    )
    test_client.post(
        "/api/pickets",
        json={"day_of_week": "Sabtu", "pic_name": "Kader RT 02", "shift_type": "libur"},
    )
    test_client.post(
        "/api/pickets",
        json={
            "day_of_week": "Sabtu",
            "pic_name": "Nonaktif",
            "shift_type": "libur",
            "is_active": False,
        },
    )
    test_client.post(
        "/api/pickets",
        json={"day_of_week": "Senin", "pic_name": "Bukan Hari Ini", "shift_type": "sekolah"},
    )

    today_resp = test_client.get("/api/pickets/today")
    assert today_resp.status_code == 200
    data = today_resp.json()
    assert data["date_wib"] == "2026-12-19"
    assert data["day_of_week"] == "Sabtu"
    assert data["total"] == 2
    assert [p["pic_name"] for p in data["sekolah"]] == ["Siswa Piket 1"]
    assert [p["pic_name"] for p in data["libur"]] == ["Kader RT 02"]


def test_reminders_include_maturing_kasgot_and_box_active_batch_fields(client):
    test_client, session_factory = client
    boxes = test_client.get("/api/boxes").json()
    today_wib = datetime.now(WIB).date()

    # Start batch with egg_gram and notes on BOX-01
    b1 = test_client.post(
        "/api/batches",
        json={
            "box_id": boxes[0]["id"],
            "start_date": (today_wib - timedelta(days=5)).isoformat(),
            "egg_gram": 3.5,
            "notes": "Telur dari kandang A",
        },
    )
    assert b1.status_code == 201

    # Verify active_batch on /api/boxes exposes egg_gram and notes
    refreshed_boxes = test_client.get("/api/boxes").json()
    box_01 = next(b for b in refreshed_boxes if b["id"] == boxes[0]["id"])
    assert box_01["active_batch"]["egg_gram"] == 3.5
    assert box_01["active_batch"]["notes"] == "Telur dari kandang A"

    # Create a harvested batch on BOX-02 with a maturing Kasgot log
    b2 = test_client.post(
        "/api/batches",
        json={
            "box_id": boxes[1]["id"],
            "start_date": (today_wib - timedelta(days=20)).isoformat(),
            "egg_gram": 3.0,
        },
    )
    assert b2.status_code == 201
    batch2_id = b2.json()["id"]
    test_client.patch(f"/api/batches/{batch2_id}", json={"status": "harvested"})

    with session_factory() as db:
        db.add(
            HarvestRoastLog(
                batch_id=batch2_id,
                harvest_date=today_wib - timedelta(days=2),
                fresh_maggot_kg=8.0,
                roasted_input_kg=5.0,
                dry_maggot_kg=1.6,
                kasgot_kg=12.5,
                kasgot_ready_date=today_wib + timedelta(days=5),
                notes="Aerasi harian",
            )
        )
        # Already past ready date -> should not appear
        db.add(
            HarvestRoastLog(
                batch_id=batch2_id,
                harvest_date=today_wib - timedelta(days=20),
                fresh_maggot_kg=7.0,
                kasgot_kg=10.0,
                kasgot_ready_date=today_wib - timedelta(days=1),
            )
        )
        db.commit()

    reminders = test_client.get("/api/reminders").json()
    kasgot_items = [r for r in reminders if r["category"] == "kasgot_maturation"]
    assert len(kasgot_items) == 1
    assert kasgot_items[0]["box_code"] == "BOX-02"
    assert kasgot_items[0]["kasgot_ready_date"] == (today_wib + timedelta(days=5)).isoformat()
    assert "Kasgot" in kasgot_items[0]["reminder_text"]
