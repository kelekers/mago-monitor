# Panduan Pemasangan Hardware ESP32 + DHT22 (MAGO-Monitor)

Firmware ini dirancang untuk mengirimkan data **Suhu (°C)** dan **Kelembapan (%)** dari 1 buah sensor **DHT22** ke backend MAGO-Monitor (`POST /api/iot/dht22`) setiap **5 menit**.

## 1. Wiring Pin ESP32 ke DHT22

| Pin DHT22 | Pin ESP32 | Keterangan |
| :--- | :--- | :--- |
| **VCC (+)** | **3.3V** | Gunakan jalur 3.3V agar aman untuk level logika GPIO ESP32 |
| **DATA (OUT / S)** | **GPIO 4** | Default `DHT_PIN = 4` di `secrets.h` (dapat diganti jika perlu) |
| **GND (-)** | **GND** | Ground bersama |

> **Catatan Resistor Pull-Up:**
> - Jika menggunakan **modul DHT22 PCB 3-pin** (sudah ada papan kecil biru/hitam), resistor pull-up 10kΩ umumnya **sudah terpasang** di modul sehingga bisa langsung disambung ke ESP32.
> - Jika menggunakan **sensor DHT22 polos 4-pin** (Pin 1 = VCC, Pin 2 = DATA, Pin 3 = NC/tidak dipakai, Pin 4 = GND), **wajib pasang resistor pull-up 10kΩ** di antara kaki **VCC (3.3V)** dan **DATA (GPIO 4)** agar pembacaan stabil dan tidak `NaN`.

## 2. Library Arduino IDE yang Dibutuhkan

1. Pastikan board **ESP32 by Espressif Systems** sudah terpasang melalui *Boards Manager* di Arduino IDE.
2. Buka **Sketch -> Include Library -> Manage Libraries...**, lalu instal:
   - **DHT sensor library** by *Adafruit*
   - **Adafruit Unified Sensor** by *Adafruit*

## 3. Konfigurasi `secrets.h`

1. Buka folder `firmware/mago_dht22/`.
2. Salin file `secrets.h.example` menjadi `secrets.h`.
3. Edit `secrets.h` sesuai konfigurasi jaringan dan server Anda:
   - `WIFI_SSID` & `WIFI_PASSWORD`: nama dan sandi Wi-Fi di area kandang.
   - `API_URL`:
     - Lokal (LAN): `"http://<IP-LAPTOP>:8000/api/iot/dht22"`
     - Produksi (HTTPS): `"https://<domain-backend-anda>/api/iot/dht22"`
   - `IOT_API_KEY`: samakan persis dengan `IOT_API_KEY` di `backend/.env` (atau environment variable server deploy).
   - `DEVICE_ID`: default `"esp32-cibunian-01"`.
   - `SEND_INTERVAL_MS`: default `300000UL` (5 menit).

> File `firmware/mago_dht22/secrets.h` sudah dimasukkan ke `.gitignore` agar sandi Wi-Fi dan API Key tidak ikut ter-commit ke Git.

## 4. Upload & Pengecekan Serial Monitor

1. Buka `firmware/mago_dht22/mago_dht22.ino` di Arduino IDE.
2. Pilih board ESP32 (misalnya **ESP32 Dev Module**) dan port COM yang sesuai.
3. Klik **Upload**.
4. Buka **Tools -> Serial Monitor** dengan baud rate **115200**.
5. Verifikasi log yang tampil:
   - `[WiFi] Terhubung! IP: 192.168.x.x`
   - `[DHT22] Suhu: 28.4 C | Kelembapan: 65.2 %`
   - `[HTTP] Status: 201 | Respons: {"reading":...}`
6. Jika status `401`, periksa kembali kesesuaian `IOT_API_KEY`. Jika `DHT22` menampilkan `NaN`, periksa kabel `GPIO 4`, `3.3V`, `GND`, dan resistor pull-up 10kΩ.

---

# Varian Sensor DHT21 (AM2301) — `firmware/mago_dht21/`

DHT21/AM2301 memakai protokol 1-wire yang sama dengan DHT22, jadi library dan alur kerjanya identik. Bedanya hanya `#define DHT_TYPE DHT21` di sketch.

- **Endpoint server sama:** data dikirim ke `POST /api/iot/dht22` dengan header `X-API-Key`. Endpoint ini menerima `device_id`, `temperature_c`, `humidity_pct` tanpa peduli jenis sensor, jadi **backend tidak perlu diubah**. Data DHT21 langsung tampil di halaman Monitor.
- **Wiring DHT21 (kabel bawaan AM2301):** merah → **3.3V**, kuning → **GPIO 4** (DATA), hitam → **GND**. AM2301 umumnya sudah punya pull-up internal; jika pembacaan sering `NaN`, tambahkan resistor 4.7kΩ–10kΩ antara DATA dan 3.3V. Jika kabelnya panjang (>3 m), beri catu 5V ke VCC dan tetap pasang pull-up ke **3.3V**.
- **Konfigurasi:** salin `firmware/mago_dht21/secrets.h.example` menjadi `secrets.h`, isi `WIFI_SSID`, `WIFI_PASSWORD`, `API_URL`, dan `IOT_API_KEY`. `DEVICE_ID` default `"esp32-cibunian-dht21-01"` supaya bisa dibedakan dari perangkat DHT22.
- **Upload:** buka `firmware/mago_dht21/mago_dht21.ino` di Arduino IDE, lalu ikuti langkah 4 di atas. Log Serial akan menampilkan `[DHT21] Suhu: ... | Kelembapan: ...` dan `[HTTP] Status: 201`.

Uji endpoint dari laptop tanpa ESP32:

```bash
curl -X POST http://localhost:8000/api/iot/dht22 \
  -H "Content-Type: application/json" \
  -H "X-API-Key: ganti-dengan-key-rahasia-esp32" \
  -d '{"device_id":"esp32-cibunian-dht21-01","temperature_c":28.4,"humidity_pct":65.2}'
```
