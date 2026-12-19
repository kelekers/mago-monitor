import csv
import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

import app.main as main_module
import app.routers.k3 as k3_router_module
import app.routers.reports as reports_router_module
from app.config import settings
from app.database import get_db

WIB = timezone(timedelta(hours=7))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sprint5.db"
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


def test_k3_checklist_crud_and_summary(client, monkeypatch: pytest.MonkeyPatch):
    test_client, _ = client

    fixed_wib = datetime(2026, 12, 19, 9, 30, 0, tzinfo=WIB)
    monkeypatch.setattr(k3_router_module, "_now_wib", lambda: fixed_wib)

    # Empty state
    initial = test_client.get("/api/k3").json()
    assert initial["items"] == []
    assert initial["summary"] == {
        "today_completed": False,
        "today_all_safe": False,
        "gas_safe_today": False,
        "total_checks": 0,
        "compliance_rate_pct": 0.0,
    }

    # Yesterday: compliant (all 4 true)
    r1 = test_client.post(
        "/api/k3",
        json={
            "check_date": "2026-12-18",
            "pic_name": "Bu Siti",
            "gloves_mask": True,
            "handwash": True,
            "box_hygiene": True,
            "gas_hose_safe": True,
            "notes": "Semua aman",
        },
    )
    assert r1.status_code == 201
    assert r1.json()["all_safe"] is True

    # Today: incomplete (gas_hose_safe = False)
    r2 = test_client.post(
        "/api/k3",
        json={
            "pic_name": "Kang Dedi",
            "gloves_mask": True,
            "handwash": True,
            "box_hygiene": True,
            "gas_hose_safe": False,
            "notes": "Regulator perlu klem baru",
        },
    )
    assert r2.status_code == 201
    assert r2.json()["check_date"] == "2026-12-19"
    assert r2.json()["all_safe"] is False

    mid = test_client.get("/api/k3?limit=30").json()
    assert mid["summary"]["today_completed"] is True
    assert mid["summary"]["today_all_safe"] is False
    assert mid["summary"]["gas_safe_today"] is False
    assert mid["summary"]["total_checks"] == 2
    assert mid["summary"]["compliance_rate_pct"] == 50.0
    assert [item["pic_name"] for item in mid["items"]] == ["Kang Dedi", "Bu Siti"]

    # Today: updated entry after fixing gas hose -> all safe
    r3 = test_client.post(
        "/api/k3",
        json={
            "check_date": "2026-12-19",
            "pic_name": "Kang Dedi",
            "gloves_mask": True,
            "handwash": True,
            "box_hygiene": True,
            "gas_hose_safe": True,
            "notes": "Klem diganti, aman",
        },
    )
    assert r3.status_code == 201

    after = test_client.get("/api/k3?limit=2").json()
    assert len(after["items"]) == 2
    assert after["summary"]["today_completed"] is True
    assert after["summary"]["today_all_safe"] is True
    assert after["summary"]["gas_safe_today"] is True
    assert after["summary"]["total_checks"] == 3
    assert after["summary"]["compliance_rate_pct"] == 66.7

    # Delete entry
    assert test_client.delete(f"/api/k3/{r2.json()['id']}").status_code == 204
    assert test_client.delete(f"/api/k3/{r2.json()['id']}").status_code == 404

    final = test_client.get("/api/k3").json()
    assert final["summary"]["total_checks"] == 2
    assert final["summary"]["compliance_rate_pct"] == 100.0


def test_reports_summary_and_csv_exports(client, monkeypatch: pytest.MonkeyPatch):
    test_client, _ = client

    fixed_wib = datetime(2026, 12, 19, 14, 0, 0, tzinfo=WIB)
    monkeypatch.setattr(reports_router_module, "_now_wib", lambda: fixed_wib)
    monkeypatch.setattr(k3_router_module, "_now_wib", lambda: fixed_wib)

    # Seed data across all domains
    boxes = test_client.get("/api/boxes").json()
    assert len(boxes) == 12

    # 2 batches: 1 active, 1 harvested
    b1 = test_client.post(
        "/api/batches",
        json={"box_id": boxes[0]["id"], "start_date": "2026-12-01", "egg_gram": 4.0},
    ).json()
    test_client.post(
        "/api/batches",
        json={"box_id": boxes[1]["id"], "start_date": "2026-12-10", "egg_gram": 3.5},
    )

    # Waste logs
    test_client.post(
        "/api/waste",
        json={"log_date": "2026-12-18", "source": "RUNA", "weight_kg": 12.5, "pic_name": "Bu Siti"},
    )
    test_client.post(
        "/api/waste",
        json={"log_date": "2026-12-19", "source": "MBG", "weight_kg": 20.0, "pic_name": "Kang Dedi"},
    )
    test_client.post(
        "/api/waste",
        json={"log_date": "2026-12-19", "source": "LAINNYA", "weight_kg": 5.5, "pic_name": "Teh Rina"},
    )

    # Harvest & Roaster (marks b1 as harvested)
    test_client.post(
        "/api/harvests",
        json={
            "batch_id": b1["id"],
            "harvest_date": "2026-12-19",
            "fresh_maggot_kg": 9.0,
            "roasted_input_kg": 6.0,
            "dry_maggot_kg": 2.0,
            "kasgot_kg": 11.5,
            "mark_batch_harvested": True,
        },
    )

    # Sensor readings
    headers = {"X-API-Key": settings.IOT_API_KEY}
    test_client.post(
        "/api/iot/dht22",
        headers=headers,
        json={"device_id": "esp32-cibunian-01", "temperature_c": 28.0, "humidity_pct": 64.0},
    )
    test_client.post(
        "/api/iot/dht22",
        headers=headers,
        json={"device_id": "esp32-cibunian-01", "temperature_c": 30.0, "humidity_pct": 66.0},
    )

    # Pond trial
    test_client.post(
        "/api/pond-trials",
        json={
            "trial_date": "2026-12-19",
            "partner_name": "Pak Ujang",
            "pond_type": "uji",
            "sample_fish_count": 20,
            "avg_weight_gram": 155.0,
            "pellet_saved_rp": 65000,
            "mortality_count": 0,
        },
    )

    # Cash transactions
    test_client.post(
        "/api/cash",
        json={
            "tx_date": "2026-12-19",
            "tx_type": "income",
            "category": "Maggot Kering",
            "amount_rp": 200000,
        },
    )
    test_client.post(
        "/api/cash",
        json={
            "tx_date": "2026-12-19",
            "tx_type": "expense",
            "category": "LPG 3 kg Roaster",
            "amount_rp": 22000,
        },
    )

    # K3 checks
    test_client.post(
        "/api/k3",
        json={
            "check_date": "2026-12-19",
            "pic_name": "Bu Siti",
            "gloves_mask": True,
            "handwash": True,
            "box_hygiene": True,
            "gas_hose_safe": True,
        },
    )

    # 1. Verify GET /api/reports/summary
    summary_resp = test_client.get("/api/reports/summary")
    assert summary_resp.status_code == 200
    s = summary_resp.json()
    assert s["active_boxes_count"] == 12
    assert s["active_batches_count"] == 1
    assert s["harvested_batches_count"] == 1
    assert s["total_waste_kg"] == 38.0
    assert s["waste_runa_kg"] == 12.5
    assert s["waste_mbg_kg"] == 20.0
    assert s["waste_other_kg"] == 5.5
    assert s["total_fresh_maggot_kg"] == 9.0
    assert s["total_dry_maggot_kg"] == 2.0
    assert s["total_kasgot_kg"] == 11.5
    assert s["avg_temp_c"] == 29.0
    assert s["avg_humidity_pct"] == 65.0
    assert s["sensor_reading_count"] == 2
    assert s["pond_trial_count"] == 1
    assert s["total_pellet_saved_rp"] == 65000
    assert s["total_income_rp"] == 200000
    assert s["total_expense_rp"] == 22000
    assert s["kader_share_rp"] == 120000
    assert s["lembaga_share_rp"] == 40000
    assert s["ops_share_rp"] == 40000
    assert s["remaining_ops_fund_rp"] == 18000
    assert s["k3_total_checks"] == 1
    assert s["k3_compliance_rate_pct"] == 100.0

    # 2. Verify CSV export for all 7 supported datasets
    expected_headers = {
        "summary": ["Metrik", "Nilai", "Satuan"],
        "waste": ["ID", "Tanggal", "Sumber", "Berat (kg)", "PIC", "Catatan"],
        "harvests": [
            "ID",
            "Tanggal Panen",
            "ID Batch",
            "Kode Boks",
            "Nama Boks",
            "Maggot Segar (kg)",
            "Input Sangrai (kg)",
            "Maggot Kering (kg)",
            "Rasio Susut (%)",
            "Kasgot (kg)",
            "Kasgot Siap Tanggal",
            "Catatan",
        ],
        "pond_trials": [
            "ID",
            "Tanggal",
            "Nama Mitra",
            "Jenis Kolam",
            "Jumlah Sampel Ikan",
            "Rata-rata Bobot (gram)",
            "Hemat Pelet (Rp)",
            "Mortalitas (ekor)",
            "Catatan",
        ],
        "cash": [
            "ID",
            "Tanggal",
            "Jenis",
            "Kategori",
            "Nominal (Rp)",
            "Upah Kader 60% (Rp)",
            "Kas Lembaga 20% (Rp)",
            "Operasional 20% (Rp)",
            "Keterangan",
        ],
        "sensor": ["ID", "Waktu (WIB)", "ID Perangkat", "Suhu (C)", "Kelembapan (%)"],
        "k3": [
            "ID",
            "Tanggal",
            "PIC",
            "Sarung Tangan & Masker",
            "Cuci Tangan Sabun",
            "Kebersihan Biopond & Rak",
            "Selang & Regulator Gas Aman",
            "Status Lengkap",
            "Catatan",
        ],
    }

    for dataset, header in expected_headers.items():
        resp = test_client.get(f"/api/reports/export?dataset={dataset}")
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/csv")
        assert (
            resp.headers["content-disposition"]
            == f'attachment; filename="mago_monitor_{dataset}_20261219.csv"'
        )
        assert resp.text.startswith("\ufeff")
        rows = list(csv.reader(io.StringIO(resp.text.lstrip("\ufeff"))))
        assert rows[0] == header
        assert len(rows) >= 2

    # 3. Invalid dataset must return HTTP 400
    invalid = test_client.get("/api/reports/export?dataset=unknown_table")
    assert invalid.status_code == 400
