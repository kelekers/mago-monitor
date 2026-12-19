# MAGO-Monitor

Aplikasi web mobile-first untuk operasional budidaya maggot BSF **Desa Cibunian (Tim Bolang ITB)**. MAGO-Monitor menghubungkan pemantauan mikroklimat real-time dari perangkat **ESP32 + 1 sensor DHT22** dengan rekomendasi aksi manual kader, manajemen boks biopond dinamis, pengingat siklus biologi & Kasgot, logbook sampah/panen/roaster, uji kolam ikan, transparansi kas bagi hasil **60:20:20**, checklist **K3 harian**, serta **ekspor laporan CSV** siap Excel.

## Fitur Utama

- **Monitor Mikroklimat (ESP32 + DHT22):** Pemantauan suhu (target 27–30°C) & kelembapan (target 60–70%), deteksi sensor offline (> 15 menit), grafik tren 24 jam, dan rekomendasi aksi manual.
- **Boks Dinamis & Piket:** Kelola jumlah boks secara fleksibel (default 12 boks, dapat ditambah/nonaktifkan tanpa menghapus riwayat), pelacakan umur batch (Hatchery Hari 1–4, Pembesaran Hari 5–17, Panen Hari 18–21), pengingat Kasgot, dan jadwal piket shift sekolah/libur.
- **Logbook Produksi & Uji Kolam:** Pencatatan sampah organik (RUNA/MBG/Lainnya), panen maggot segar & sangrai roaster (rasio susut otomatis & jadwal kematangan Kasgot), serta perbandingan kolam uji vs kontrol.
- **Kas 60:20:20, K3 & Ekspor CSV:** Pemisahan otomatis setiap pemasukan menjadi **60% Upah Kader**, **20% Kas Lembaga**, dan **20% Operasional** (LPG/PLN/kemasan), checklist K3 harian (termasuk validasi keamanan selang gas roaster), panduan saku SOP, serta unduh CSV (UTF-8 BOM) untuk ringkasan dampak dan setiap tabel.

## Struktur Proyek

```text
mago-monitor/
├── backend/                  # FastAPI + SQLAlchemy 2.0 (SQLite / PostgreSQL-ready)
│   ├── app/
│   │   ├── models/           # 9 tabel database operasional & sensor
│   │   ├── routers/          # Endpoint REST API (/api/*)
│   │   ├── schemas/          # Skema validasi Pydantic
│   │   ├── services/         # Seeder & logika bisnis
│   │   └── main.py
│   ├── tests/                # Pengujian otomatis pytest
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/                 # React + TypeScript + Vite + Tailwind CSS v4
│   ├── src/
│   │   ├── components/       # Layout mobile-first & navigasi bawah
│   │   ├── lib/              # API client & formatter lokal (WIB / Rupiah)
│   │   ├── pages/            # Monitor, Boks & Piket, Logbook, Kas & K3
│   │   └── types/
│   └── vercel.json           # Rewrite SPA untuk Vercel
├── firmware/
│   ├── mago_dht22/           # Sketch Arduino ESP32 + DHT22 & secrets.h.example
│   └── README.md             # Panduan wiring & flashing ESP32
└── docs/
    └── SPEC.md               # Spesifikasi teknis & aturan bisnis
```

## Menjalankan Secara Lokal

### 1. Backend (FastAPI)

```bash
cd backend
cp .env.example .env
# Menggunakan uv:
uv sync
uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Atau dengan Python `venv` + `pip`:

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs tersedia di `http://localhost:8000/docs`.

### 2. Frontend (React + Vite)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Aplikasi web dapat dibuka di `http://localhost:5173`.

### 3. Pengujian & Build

```bash
# Tes backend
cd backend && uv run pytest

# Build produksi frontend
cd frontend && npm run build
```

## Flashing Firmware ESP32 + DHT22

1. Sambungkan sensor DHT22 ke ESP32: `VCC -> 3.3V`, `DATA -> GPIO 4`, `GND -> GND` (pasang resistor pull-up 10kΩ antara `VCC` dan `DATA` jika memakai DHT22 4-pin polos).
2. Salin `firmware/mago_dht22/secrets.h.example` menjadi `firmware/mago_dht22/secrets.h`, lalu isi `WIFI_SSID`, `WIFI_PASSWORD`, `API_URL`, dan `IOT_API_KEY`.
3. Instal library **DHT sensor library (Adafruit)** dan **Adafruit Unified Sensor** di Arduino IDE, lalu upload `firmware/mago_dht22/mago_dht22.ino`.
4. Lihat detail lengkap dan troubleshooting di [`firmware/README.md`](firmware/README.md).

## Langkah Deploy Cepat

### Backend (Railway / Render / VPS)
1. Arahkan root directory layanan ke folder `backend/` (Dockerfile sudah tersedia di `backend/Dockerfile`).
2. Atur environment variables:
   - `APP_NAME=MAGO-Monitor API`
   - `DATABASE_URL` (SQLite persisten dengan volume atau PostgreSQL URL dari Railway/Render)
   - `IOT_API_KEY` (kunci rahasia acak yang sama dengan `secrets.h` di ESP32)
   - `CORS_ORIGINS=https://<domain-frontend-vercel-anda>`
3. Pastikan endpoint `/api/health` mengembalikan `{"status": "ok", ...}`.

### Frontend (Vercel)
1. Impor repositori ke Vercel dan atur **Root Directory** ke `frontend`.
2. Konfigurasi `frontend/vercel.json` sudah otomatis menangani SPA rewrite ke `/index.html`.
3. Tambahkan environment variable:
   - `VITE_API_BASE_URL=https://<domain-backend-anda>/api`
4. Deploy, lalu pastikan domain produksi Vercel sudah ditambahkan ke `CORS_ORIGINS` di backend.
