# MAGO-Monitor

Aplikasi web mobile-first yang tenang, sederhana, dan minim teks untuk ibu-ibu bank sampah budidaya maggot BSF **Desa Cibunian (Tim Bolang ITB)**. Menghubungkan pemantauan suhu & kelembapan real-time dari **ESP32 + DHT22** dengan prediksi jadwal pakan dan pencatatan panen per boks.

## Fitur Utama (2 Halaman Tab)

1. **Beranda (`HomePage`) — Pantauan & Pencatatan Harian:**
   - **Kondisi Kandang:** Rangkuman angka **Suhu (°C)** & **Kelembapan (%)** beserta status aman atau tindakan singkat (tanpa grafik).
   - **Boks:** Daftar semua boks dengan filter cepat (`Semua`, `Makan`, `Kosong`, `Panen`), tambah boks dinamis, **Mulai Siklus** dengan input **Berat Awal Larva (gram)**, prediksi otomatis **kebutuhan pakan harian** & **kapan butuh diberi makan lagi** berdasarkan kurva pertumbuhan `H+` dan pakan terakhir, serta pencatatan **Beri Makan (gram)**.
2. **Panen (`HarvestPage`) — Pencatatan Akhir Siklus:**
   - Pilih boks aktif (boks siap panen `H+18+` tampil paling atas), isi **Maggot (kg)** dan **Kasgot (opsional)** — boks otomatis kosong setelah panen disimpan, dilengkapi **Riwayat Panen**.

## Struktur Proyek

```text
mago-monitor/
├── api/                      # Entrypoint serverless Vercel
├── backend/                  # FastAPI + SQLAlchemy 2.0 (SQLite / PostgreSQL-ready)
│   ├── app/
│   │   ├── models/           # 5 tabel inti: biopond_boxes, batches, feeding_logs, harvest_logs, sensor_readings
│   │   ├── routers/          # /api/iot/*, /api/boxes/*, /api/batches/*, /api/harvests/*
│   │   ├── schemas/          # Skema validasi Pydantic
│   │   ├── services/         # Seeder, kurva prediksi pakan BSF, evaluasi sensor
│   │   └── main.py
│   ├── seed_demo.py          # Data contoh untuk pengembangan/demo
│   └── tests/                # Pengujian otomatis pytest
├── frontend/                 # React + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── components/       # Layout 2-tab (Beranda & Panen)
│       ├── lib/              # API client & formatter lokal (WIB / gram / kg)
│       ├── pages/            # HomePage (Beranda) & HarvestPage (Panen)
│       └── types/
├── firmware/
│   ├── mago_dht22/           # Sketch Arduino ESP32 + DHT22 & secrets.h.example
│   └── README.md             # Panduan wiring & flashing ESP32
└── docs/
    └── SPEC.md               # Spesifikasi teknis & rumus prediksi pakan BSF
```

## Menjalankan Secara Lokal

### 1. Backend (FastAPI)

```bash
cd backend
cp .env.example .env
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend (React + Vite)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

### 3. Pengujian & Build

```bash
cd backend && uv run pytest
cd frontend && npm run lint && npm run build
```

## Deploy di Vercel + Neon PostgreSQL

1. Deploy project Vercel dari root repo (`.`) menggunakan `vercel.json` dan `api/index.py`.
2. Atur Environment Variables (`APP_NAME`, `DATABASE_URL`, `IOT_API_KEY`, `CORS_ORIGINS`).
3. Update `firmware/mago_dht22/secrets.h`:
   - `API_URL="https://<domain-vercel-anda>.vercel.app/api/iot/dht22"`
   - `IOT_API_KEY="<nilai sama persis dengan Vercel>"`
