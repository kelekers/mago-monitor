# MAGO-Monitor Technical Specification

## 1. Ringkasan Sistem
MAGO-Monitor adalah aplikasi web mobile-first yang tenang, sederhana, dan minim teks untuk ibu-ibu bank sampah budidaya maggot BSF **Desa Cibunian (Tim Bolang ITB)**. Perangkat keras IoT hanya menggunakan **ESP32 + 1 sensor DHT22** (suhu dan kelembapan).

Aplikasi terdiri dari **2 halaman tab**:
1. **Beranda (Harian)**: Rangkuman suhu & kelembapan (apakah aman atau perlu tindakan, tanpa grafik), ditambah daftar boks untuk memulai siklus (dengan berat awal larva), memprediksi jadwal & takaran pakan harian, serta mencatat pemberian makan (gram).
2. **Panen (Akhir Siklus)**: Pencatatan hasil panen (berat maggot kg & kasgot opsional) yang otomatis mengosongkan boks untuk siklus baru, beserta riwayat panen.

## 2. Prinsip UI/UX
- **Mobile-first & Tenang**: Latar netral `#F6F7F6`, kartu putih datar `#FFFFFF`, garis tipis `#E4E7E5`, 1 warna utama hijau tua `#1B6B3A`.
- **Anti-clutter**: Tanpa warna-warni berlebih, tanpa tumpukan pill, tanpa grafik di beranda, dan hanya menampilkan informasi penting (1–3 kata per label).
- Warna amber (`#B45309`) hanya muncul saat perlu tindakan (perlu makan / suhu kurang ideal) dan merah (`#B91C1C`) hanya untuk bahaya atau sensor offline.

## 3. Aturan Bisnis & Formula Prediksi Pakan BSF

### A. Sensor DHT22 (Suhu & Kelembapan)
- Rentang aman: Suhu `27–30°C`, Kelembapan `60–70%`.
- Suhu `> 32°C`: Terlalu panas → buka ventilasi & aduk media.
- Suhu `> 30°C`: Agak panas → buka ventilasi.
- Suhu `< 27°C`: Agak dingin → kurangi bukaan ventilasi.
- Kelembapan `< 60%`: Agak kering → semprot air tipis.
- Kelembapan `> 75%`: Terlalu basah → tambah dedak kering.
- Offline detection: Data terakhir `> 15 menit` → status `Offline`.

### B. Formula Prediksi Kebutuhan & Jadwal Pakan Larva BSF
Berdasarkan acuan Eawag-Sandec (*Black Soldier Fly Biowaste Processing*) dan praktik lapangan *baby maggot* umur ±5 hari (5-DOL):

1. **Estimasi Populasi Larva ($N$)** dari **Berat Awal Larva ($W_0$, gram)**:
   - Bobot lapangan 1 ekor *baby maggot* 5-DOL ≈ `4 mg` (`250 ekor/gram`):
   $$N = W_0 \times 250$$

2. **Laju Makan per Ekor berdasarkan Hari Siklus ($H+d$)** dalam `mg pakan basah / ekor / hari`:
   - Daya makan larva naik mengikuti kurva sigmoid pertumbuhan instar (dari ~11 mg/ekor/hari pada `H+1` hingga puncak ~134 mg/ekor/hari pada `H+12–14`), lalu melandai setelah `H+14` menjelang fase prapupa (`H+18` siap panen):
   $$r(d) = \frac{140}{1 + e^{-0.42(d - 6.8)}} \times \text{taper}(d)$$
   dengan $\text{taper}(d) = 1$ untuk $d \le 14$, dan $\text{taper}(d) = \frac{1}{1 + e^{0.95(d - 16.5)}}$ untuk $d > 14$.
   - Total konsumsi kumulatif `H+1` s.d. `H+17` ≈ `1,32 g/ekor` (`~13 kg` sampah organik per 10.000 larva), sesuai rentang literatur Eawag-Sandec (`10–14 kg / 10.000 larva`).

3. **Kebutuhan Pakan Harian Boks ($R_{\text{hari}}$, gram/hari)**:
   $$R_{\text{hari}}(d) = \frac{W_0 \times 250 \times r(d)}{1000}$$
   *(Disarankan ke pengguna dengan pembulatan praktis kelipatan 50 g).*

4. **Prediksi Kapan Butuh Diberi Makan Lagi (`next_feed_at`)**:
   - Sistem menghitung sisa pakan secara kronologis dari riwayat input pakan (`feeding_logs`) hingga waktu sekarang (`now`), dikurangi konsumsi larva per jam $R_{\text{hari}}(d(t))/24$ yang terus meningkat seiring bertambahnya `H+`.
   - Jika sisa pakan ≤ 1 g → status **`Perlu makan`** (`Sekarang`).
   - Jika sisa pakan masih ada → diintegrasikan maju per jam mengikuti kenaikan nafsu makan pada hari berikutnya hingga sisa mencapai 0 → menghasilkan **`hours_until_next_feed`** dan **`next_feed_at`** (mis. `13 jam lagi` atau `Besok, 09.00`).
   - Mulai `H+18` → status **`Siap panen`** (arahkan ke tab **Panen**).

## 4. Tabel Database (5 Tabel Inti)
1. `biopond_boxes`: `id`, `code`, `name`, `rack_group`, `is_active`, `created_at`
2. `batches`: `id`, `box_id`, `start_date`, `initial_larvae_gram`, `egg_gram`, `status`, `harvest_date`, `notes`
3. `feeding_logs`: `id`, `batch_id`, `feed_date`, `amount_gram`, `created_at`
4. `harvest_logs`: `id`, `batch_id`, `harvest_date`, `maggot_kg`, `kasgot_kg`, `created_at`
5. `sensor_readings`: `id`, `device_id`, `temperature_c`, `humidity_pct`, `recorded_at`
