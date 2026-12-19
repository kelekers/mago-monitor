from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

import app.main as main_module
import app.routers.waste as waste_router_module
from app.database import get_db

WIB = timezone(timedelta(hours=7))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sprint4.db"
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


def test_waste_logs_crud_summary_and_filters(client, monkeypatch: pytest.MonkeyPatch):
    test_client, _ = client

    fixed_wib = datetime(2026, 12, 19, 10, 0, 0, tzinfo=WIB)
    monkeypatch.setattr(waste_router_module, "_now_wib", lambda: fixed_wib)

    # Create logs across sources & months
    r1 = test_client.post(
        "/api/waste",
        json={
            "log_date": "2026-11-28",
            "source": "RUNA",
            "weight_kg": 10.5,
            "pic_name": "Bu Siti",
            "notes": "Bulan lalu",
        },
    )
    assert r1.status_code == 201

    r2 = test_client.post(
        "/api/waste",
        json={
            "log_date": "2026-12-10",
            "source": "mbg",
            "weight_kg": 15.0,
            "pic_name": "Kang Dedi",
        },
    )
    assert r2.status_code == 201
    assert r2.json()["source"] == "MBG"

    r3 = test_client.post(
        "/api/waste",
        json={
            "log_date": "2026-12-18",
            "source": "LAINNYA",
            "weight_kg": 4.5,
            "pic_name": "Teh Rina",
        },
    )
    assert r3.status_code == 201

    # Validation check: weight_kg <= 0
    bad = test_client.post(
        "/api/waste",
        json={
            "log_date": "2026-12-18",
            "source": "RUNA",
            "weight_kg": 0,
            "pic_name": "Bu Siti",
        },
    )
    assert bad.status_code == 422

    # List all + verify summary
    list_resp = test_client.get("/api/waste?source=&limit=50")
    assert list_resp.status_code == 200
    data = list_resp.json()
    assert [i["log_date"] for i in data["items"]] == [
        "2026-12-18",
        "2026-12-10",
        "2026-11-28",
    ]
    assert data["summary"]["total_kg"] == 30.0
    assert data["summary"]["monthly_kg"] == 19.5
    assert data["summary"]["by_source"] == {
        "RUNA": 10.5,
        "MBG": 15.0,
        "LAINNYA": 4.5,
    }

    # Filter by source & limit
    filtered = test_client.get("/api/waste?source=MBG&limit=1").json()
    assert len(filtered["items"]) == 1
    assert filtered["items"][0]["source"] == "MBG"

    # Delete log
    del_resp = test_client.delete(f"/api/waste/{r3.json()['id']}")
    assert del_resp.status_code == 204
    assert test_client.delete(f"/api/waste/{r3.json()['id']}").status_code == 404


def test_harvest_roaster_shrinkage_kasgot_reminder_and_batch_update(client):
    test_client, _ = client
    boxes = test_client.get("/api/boxes").json()
    today_wib = datetime.now(WIB).date()

    # Start an active batch on BOX-01
    b1 = test_client.post(
        "/api/batches",
        json={
            "box_id": boxes[0]["id"],
            "start_date": (today_wib - timedelta(days=19)).isoformat(),
            "egg_gram": 4.0,
        },
    )
    assert b1.status_code == 201
    batch_id = b1.json()["id"]

    # Invalid: roasted_input_kg > fresh_maggot_kg
    bad1 = test_client.post(
        "/api/harvests",
        json={
            "batch_id": batch_id,
            "harvest_date": today_wib.isoformat(),
            "fresh_maggot_kg": 5.0,
            "roasted_input_kg": 6.0,
            "dry_maggot_kg": 2.0,
        },
    )
    assert bad1.status_code == 422

    # Invalid: dry_maggot_kg > roasted_input_kg
    bad2 = test_client.post(
        "/api/harvests",
        json={
            "batch_id": batch_id,
            "harvest_date": today_wib.isoformat(),
            "fresh_maggot_kg": 8.0,
            "roasted_input_kg": 5.0,
            "dry_maggot_kg": 5.5,
        },
    )
    assert bad2.status_code == 422

    # Valid harvest with roasting + kasgot (auto +10 days & auto mark batch harvested)
    h1 = test_client.post(
        "/api/harvests",
        json={
            "batch_id": batch_id,
            "harvest_date": today_wib.isoformat(),
            "fresh_maggot_kg": 10.0,
            "roasted_input_kg": 6.0,
            "dry_maggot_kg": 2.0,
            "kasgot_kg": 12.0,
            "notes": "Panen perdana",
            "mark_batch_harvested": True,
        },
    )
    assert h1.status_code == 201
    h1_data = h1.json()
    assert h1_data["shrinkage_pct"] == 66.7
    assert h1_data["kasgot_ready_date"] == (today_wib + timedelta(days=10)).isoformat()
    assert h1_data["box_code"] == "BOX-01"

    # Batch should now be harvested
    active_batches = test_client.get("/api/batches?status=active").json()
    assert all(b["id"] != batch_id for b in active_batches)
    harvested_batches = test_client.get("/api/batches?status=harvested").json()
    matched = next(b for b in harvested_batches if b["id"] == batch_id)
    assert matched["harvest_date"] == today_wib.isoformat()

    # Kasgot reminder must immediately appear in GET /api/reminders
    reminders = test_client.get("/api/reminders").json()
    kasgot_reminders = [r for r in reminders if r["category"] == "kasgot_maturation"]
    assert len(kasgot_reminders) == 1
    assert kasgot_reminders[0]["box_code"] == "BOX-01"
    assert kasgot_reminders[0]["kasgot_ready_date"] == (
        today_wib + timedelta(days=10)
    ).isoformat()

    # Second log without roasting -> shrinkage_pct is None
    h2 = test_client.post(
        "/api/harvests",
        json={
            "batch_id": batch_id,
            "harvest_date": today_wib.isoformat(),
            "fresh_maggot_kg": 4.0,
            "roasted_input_kg": 0.0,
            "dry_maggot_kg": 0.0,
            "kasgot_kg": 0.0,
            "mark_batch_harvested": False,
        },
    )
    assert h2.status_code == 201
    assert h2.json()["shrinkage_pct"] is None
    assert h2.json()["kasgot_ready_date"] is None

    # Summary check
    summary = test_client.get("/api/harvests").json()["summary"]
    assert summary["total_fresh_kg"] == 14.0
    assert summary["total_roasted_input_kg"] == 6.0
    assert summary["total_dry_kg"] == 2.0
    assert summary["avg_shrinkage_pct"] == 66.7
    assert summary["total_kasgot_kg"] == 12.0

    # Delete harvest log
    assert test_client.delete(f"/api/harvests/{h2.json()['id']}").status_code == 204


def test_pond_trials_crud_and_comparison_summary(client):
    test_client, _ = client

    entries = [
        {
            "trial_date": "2026-12-15",
            "partner_name": "Pak Ujang",
            "pond_type": "uji",
            "sample_fish_count": 20,
            "avg_weight_gram": 150.0,
            "pellet_saved_rp": 45000,
            "mortality_count": 1,
        },
        {
            "trial_date": "2026-12-16",
            "partner_name": "pak ujang",  # same partner, different casing
            "pond_type": "kontrol",
            "sample_fish_count": 20,
            "avg_weight_gram": 120.0,
            "pellet_saved_rp": 0,
            "mortality_count": 3,
        },
        {
            "trial_date": "2026-12-18",
            "partner_name": "Bu Neneng",
            "pond_type": "uji",
            "sample_fish_count": 15,
            "avg_weight_gram": 170.0,
            "pellet_saved_rp": 30000,
            "mortality_count": 0,
        },
    ]
    created_ids = []
    for entry in entries:
        resp = test_client.post("/api/pond-trials", json=entry)
        assert resp.status_code == 201
        created_ids.append(resp.json()["id"])

    # Invalid pond_type
    bad = test_client.post(
        "/api/pond-trials",
        json={
            "partner_name": "Pak Budi",
            "pond_type": "lain",
            "sample_fish_count": 10,
            "avg_weight_gram": 100.0,
        },
    )
    assert bad.status_code == 422

    # Summary check
    res = test_client.get("/api/pond-trials").json()
    summary = res["summary"]
    assert summary["avg_weight_uji_gram"] == 160.0
    assert summary["avg_weight_kontrol_gram"] == 120.0
    assert summary["total_pellet_saved_rp"] == 75000
    assert summary["mortality_uji"] == 1
    assert summary["mortality_kontrol"] == 3
    assert summary["partner_count"] == 2

    # Delete
    assert test_client.delete(f"/api/pond-trials/{created_ids[0]}").status_code == 204


def test_cash_60_20_20_exact_split_and_ops_fund_tracking(client):
    test_client, _ = client

    # Income 1: round number (150.000 -> 90.000 / 30.000 / 30.000)
    inc1 = test_client.post(
        "/api/cash",
        json={
            "tx_date": "2026-12-15",
            "tx_type": "income",
            "category": "Maggot Kering",
            "amount_rp": 150000,
            "description": "Jual 3 kg kering",
        },
    )
    assert inc1.status_code == 201
    d1 = inc1.json()
    assert d1["kader_share_rp"] == 90000
    assert d1["lembaga_share_rp"] == 30000
    assert d1["ops_share_rp"] == 30000
    assert d1["kader_share_rp"] + d1["lembaga_share_rp"] + d1["ops_share_rp"] == 150000

    # Income 2: odd number (33.333) to guarantee 100% exact sum with zero rounding drift
    inc2 = test_client.post(
        "/api/cash",
        json={
            "tx_date": "2026-12-16",
            "tx_type": "income",
            "category": "Pupuk Kasgot",
            "amount_rp": 33333,
        },
    )
    assert inc2.status_code == 201
    d2 = inc2.json()
    assert d2["kader_share_rp"] + d2["lembaga_share_rp"] + d2["ops_share_rp"] == 33333

    # Expense: LPG 3 kg + Listrik PLN exceeding ops share to test negative remaining_ops_fund_rp
    exp1 = test_client.post(
        "/api/cash",
        json={
            "tx_date": "2026-12-18",
            "tx_type": "expense",
            "category": "LPG 3 kg Roaster",
            "amount_rp": 45000,
            "description": "2 tabung gas",
        },
    )
    assert exp1.status_code == 201
    e1 = exp1.json()
    assert e1["kader_share_rp"] == 0
    assert e1["lembaga_share_rp"] == 0
    assert e1["ops_share_rp"] == 0

    # Check summary
    all_cash = test_client.get("/api/cash").json()
    s = all_cash["summary"]
    assert s["total_income_rp"] == 183333
    assert s["total_expense_rp"] == 45000
    assert s["net_balance_rp"] == 138333
    assert (
        s["total_kader_share_rp"]
        + s["total_lembaga_share_rp"]
        + s["total_ops_share_rp"]
        == 183333
    )
    assert s["remaining_ops_fund_rp"] == s["total_ops_share_rp"] - 45000
    assert s["remaining_ops_fund_rp"] < 0

    # Filter by tx_type
    only_income = test_client.get("/api/cash?tx_type=income").json()
    assert len(only_income["items"]) == 2
    assert all(i["tx_type"] == "income" for i in only_income["items"])

    only_expense = test_client.get("/api/cash?tx_type=expense").json()
    assert len(only_expense["items"]) == 1
    assert only_expense["items"][0]["tx_type"] == "expense"

    # Delete
    assert test_client.delete(f"/api/cash/{e1['id']}").status_code == 204
