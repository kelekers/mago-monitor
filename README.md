# MAGO-Monitor

Aplikasi web mobile-first untuk operasional budidaya maggot BSF **Desa Cibunian (Tim Bolang ITB)**. MAGO-Monitor menghubungkan pemantauan mikroklimat real-time dari perangkat **ESP32 + 1 sensor DHT22** dengan rekomendasi aksi manual kader, manajemen boks biopond dinamis, pengingat siklus biologi & Kasgot, logbook sampah/panen/roaster, uji kolam ikan, transparansi kas bagi hasil **60:20:20**, checklist **K3 harian**, serta **ekspor laporan CSV** siap Excel.

Antarmuka didesain ulang dengan identitas **Magobox** (maskot maggot ramah, warna-warni kontras tinggi, tombol besar, label ringkas, dan form progresif) agar mudah digunakan oleh ibu-ibu kader di lapangan tanpa teks kecil yang membebani.

## Fitur Utama

- **Beranda / Monitor (`MonitorPage`):** Maskot Magobox adaptif (senyum / berkeringat / tidur saat offline), kartu besar Suhu (27–30°C) & Kelembapan (60–70%), banner rekomendasi singkat yang bisa diperluas, grafik area tren 24 jam (toggle Suhu/Lembap), ringkasan siklus boks berwarna (**Lihat Lengkap / Lihat Ringkas**), baris Tugas Hari Ini (K3 & Piket), serta 3 tombol akses cepat.
- **Boks & Piket (`BoxesPage`):** Hero dinamis `Status N Boks` dengan tombol `+ Boks`, filter chip (`Semua`, `Isi`, `Kosong`, `Panen`) & filter rak, grid 2 kolom visual dengan ikon larva per fase, bottom sheet aksi boks (Mulai Siklus, Panen, Catatan/Batal, Ubah Boks), pengingat otomatis, serta sub-tab **Jadwal Piket** (shift sekolah/libur).
- **Logbook (`LogbookPage`):** 3 tab berwarna (**Sampah**, **Panen**, **Kolam**) dengan form 2–3 langkah sederhana, tombol cepat berat (`2/5/10/15 kg`), memori nama petugas terakhir via `localStorage`, serta kolom opsional tersembunyi (`+ Sangrai`, `+ Kasgot`, `Detail Lain`).
- **Kas & K3 (`FinanceK3Page`):** Ringkasan saldo & bagi hasil otomatis **60% Kader / 20% Lembaga / 20% Operasional**, form kas cepat dengan nominal preset (`25–200 rb`) dan pratinjau bagi hasil live, checklist K3 harian 4 poin (termasuk validasi gas roaster `Wajib Sangrai`), panduan saku SOP (collapsible), serta ekspor CSV siap Excel (**Unduh Laporan** & **Tabel Lain**).

## Struktur Proyek

```text
mago-monitor/
├── backend/                  # FastAPI + SQLAlchemy 2.0 (SQLite / PostgreSQL-ready)
│   ├── app/
│   │   ├── models/           # 9 tabel database operasional & sensor
│   │   ├── routers/          # Endpoint REST API (/api/*)
│   │   ├── schemas/          # Skema validasi Pydantic
│   │   ├── services/         # Seeder & logika bisnis
│   │   ├── config.py         # Konfigurasi & normalisasi DATABASE_URL Postgres
│   │   └── main.py
│   ├── tests/                # Pengujian otomatis pytest
│   ├── Dockerfile            # Siap deploy ke Render / platform Docker
│   ├── pyproject.toml
│   └── requirements.txt      # Termasuk driver psycopg[binary] untuk PostgreSQL
├── frontend/                 # React + TypeScript + Vite + Tailwind CSS v4
│   ├── src/
│   │   ├── components/       # Layout mobile-first & MaggotMascot SVG
│   │   ├── lib/              # API client & formatter lokal (WIB / Rupiah)
│   │   ├── pages/            # Monitor, Boks & Piket, Logbook, Kas & K3
│   │   └── types/
│   └── vercel.json           # Rewrite SPA untuk Vercel
├── firmware/
│   ├── mago_dht22/           # Sketch Arduino ESP32 + DHT22 & secrets.h.example
│   └── README.md             # Panduan wiring & flashing ESP32
├── docs/
│   └── SPEC.md               # Spesifikasi teknis & aturan bisnis
└── render.yaml               # Blueprint deploy gratis Backend di Render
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

## Panduan Deploy 100% Gratis

Kombinasi yang direkomendasikan (tanpa kartu kredit & data aman):

- **Database:** [Neon](https://neon.tech) (PostgreSQL gratis permanen — tidak kadaluarsa 30 hari)
- **Backend:** [Render](https://render.com) (Free Web Service via `render.yaml` / `backend/Dockerfile`)
- **Frontend:** [Vercel](https://vercel.com) (Hobby Free Plan, `frontend/vercel.json` sudah siap)

### Langkah 1: Push ke GitHub
1. Buat repository baru di GitHub (misal `mago-monitor`).
2. Hubungkan dan push:
   ```bash
   git remote add origin https://github.com/<username>/mago-monitor.git
   git push -u origin master
   ```

### Langkah 2: Buat Database Gratis di Neon
1. Login ke [neon.tech](https://neon.tech) dan buat project baru (region terdekat: Singapore `ap-southeast-1`).
2. Salin **Connection String** (dimulai dengan `postgresql://...`). Driver `psycopg` dan normalisasi URL di `backend/app/config.py` sudah otomatis menanganinya.

### Langkah 3: Deploy Backend di Render
1. Login ke [render.com](https://render.com) → **New** → **Blueprint** (pilih repo `mago-monitor`, otomatis membaca `render.yaml`), atau **New Web Service** dengan Root Directory `backend`.
2. Isi Environment Variables:
   - `APP_NAME=MAGO-Monitor API`
   - `DATABASE_URL=<connection string dari Neon>`
   - `IOT_API_KEY=<otomatis digenerate atau isi kunci rahasia untuk ESP32>`
   - `CORS_ORIGINS=https://<nama-project-vercel>.vercel.app` (bisa diperbarui setelah Langkah 4)
3. Cek endpoint `https://<domain-render>.onrender.com/api/health` hingga muncul `{"status":"ok",...}`.

> **Catatan Free Tier Render:** Layanan akan *sleep* setelah 15 menit tanpa akses (~30–50 detik saat bangun). Jika ESP32 mengirim data tiap beberapa menit, atau menggunakan layanan ping gratis (misal `cron-job.org` ke `/api/health` setiap 10 menit), backend akan tetap responsif.

### Langkah 4: Deploy Frontend di Vercel
1. Login ke [vercel.com](https://vercel.com) → **Add New Project** → pilih repo `mago-monitor`.
2. Atur **Root Directory** ke `frontend`.
3. Tambahkan Environment Variable:
   - `VITE_API_BASE_URL=https://<domain-render>.onrender.com/api`
4. Klik **Deploy**.
5. Setelah dapat URL Vercel (misal `https://mago-monitor.vercel.app`), pastikan URL tersebut sudah dimasukkan ke `CORS_ORIGINS` di Render lalu redeploy/save.

### Langkah 5: Hubungkan ESP32
Update `firmware/mago_dht22/secrets.h`:
- `API_URL="https://<domain-render>.onrender.com/api/iot/readings"`
- `IOT_API_KEY="<nilai sama persis dengan Render>"`
