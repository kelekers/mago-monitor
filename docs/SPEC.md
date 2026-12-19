# MAGO-Monitor Technical Specification

## 1. Ringkasan Sistem
MAGO-Monitor adalah aplikasi web mobile-first untuk operasional budidaya maggot BSF Desa Cibunian (Tim Bolang ITB). Perangkat keras IoT hanya menggunakan ESP32 + 1 sensor DHT22 (suhu dan kelembapan), tanpa panel surya, tanpa sensor amonia, dan tanpa aktuator otomatis. Website berperan sebagai pemantau mikroklimat, pemberi rekomendasi aksi manual, pengingat siklus boks, logbook sampah & sangrai roaster, uji kolam ikan, serta transparansi kas bagi hasil.

## 2. Tech Stack & Prinsip Desain
- Backend: Python 3.12+, FastAPI, SQLAlchemy 2.0, SQLite (dev) / PostgreSQL-ready via DATABASE_URL.
- Frontend: React + TypeScript + Vite + Tailwind CSS v4 + Lucide React + Recharts.
- UI/UX: Mobile-first, clean light-mode, kontras tinggi untuk pemakaian luar ruangan.
- Palet Warna:
  - Background utama: #F8FAF9
  - Permukaan kartu sekunder: #EAF3EE
  - Kartu konten: #FFFFFF
  - Aksen primer: #1F6E43 (hijau tua) dan #2E8B57 (hijau daun)
  - Teks utama: #1A241E
  - Status peringatan: Amber (#D97706) untuk waspada, Merah (#DC2626) untuk bahaya.
- Larangan Desain: Jangan gunakan dark mode gradient atau komponen simulasi hardware yang tidak ada (hapus panel surya, sensor amonia, saklar kipas otomatis, dan saklar mist otomatis).

## 3. Aturan Bisnis Inti
### A. Manajemen Boks Dinamis (Adjustable)
- Default awal saat seed: 12 boks aktif (Boks 1 s.d. Boks 12).
- Jumlah boks TIDAK boleh di-hardcode di frontend maupun backend.
- Pengguna dapat menambah boks baru (misalnya menjadi 15 atau 18 boks), mengubah label/lokasi rak, atau menonaktifkan boks rusak tanpa menghapus riwayat batch lama.

### B. Logika Rekomendasi Aksi Manual (Sensor DHT22)
- Rentang optimal: Suhu 27-30 C, Kelembapan 60-70%.
- Suhu > 30 C: Peringatan panas -> sarankan buka penutup jaring/ventilasi dan aduk tipis media.
- Kelembapan < 60%: Peringatan kering -> sarankan semprot air tipis atau tambah pakan sayur berair.
- Kelembapan > 75%: Peringatan terlalu basah -> sarankan tambah dedak/serbuk kering dan kurangi sampah berkuah.
- Offline detection: Jika data terakhir lebih dari 15 menit, tampilkan badge "Sensor Offline / Cek Wi-Fi".

### C. Siklus Biologi & Pengingat (Per Boks)
- Hari 1-4: Fase Penetasan (Hatchery) -> pengingat pindah ke Magobox di Hari ke-4.
- Hari 5-17: Fase Pembesaran -> pengingat pemberian pakan rutin.
- Hari 18-21: Fase Panen Puncak Protein -> pengingat panen sebelum pupa hitam & sisihkan 10% prepupa ke kandang kawin.
- Pascapanen Kasgot: Pengingat pembalikan/aerasi residu Kasgot selama 7-14 hari.

### D. Produksi, Roaster, dan Kas 60:20:20
- Sumber sampah: RUNA (Rumah Tangga), Sekolah (MBG), atau Lainnya.
- Log Panen & Roaster: Mencatat berat maggot segar (kg), input sangrai roaster (kg), hasil maggot kering (kg), rasio susut otomatis, dan berat Kasgot (kg).
- Bagi Hasil Otomatis tiap transaksi pemasukan:
  - 60% Upah Kader
  - 20% Kas Lembaga (RUNA/Sekolah)
  - 20% Operasional & Perawatan (dipakai untuk pengeluaran LPG 3 kg roaster, iuran listrik PLN, dan kemasan).

## 4. Garis Besar Tabel Database
1. `biopond_boxes`: id, code, name, rack_group, is_active, created_at
2. `batches`: id, box_id, start_date, egg_gram, status (active/harvested/cancelled), harvest_date, notes
3. `sensor_readings`: id, device_id, temperature_c, humidity_pct, recorded_at
4. `waste_logs`: id, log_date, source (RUNA/MBG/LAINNYA), weight_kg, pic_name, notes
5. `harvest_roast_logs`: id, batch_id, harvest_date, fresh_maggot_kg, roasted_input_kg, dry_maggot_kg, kasgot_kg, kasgot_ready_date, notes
6. `pond_trials`: id, trial_date, partner_name, pond_type (uji/kontrol), sample_fish_count, avg_weight_gram, pellet_saved_rp, mortality_count, notes
7. `cash_transactions`: id, tx_date, tx_type (income/expense), category, amount_rp, kader_share_rp, lembaga_share_rp, ops_share_rp, description
8. `picket_schedules`: id, day_of_week, pic_name, shift_type (sekolah/libur), is_active
9. `k3_checklists`: id, check_date, pic_name, gloves_mask, handwash, box_hygiene, gas_hose_safe, notes