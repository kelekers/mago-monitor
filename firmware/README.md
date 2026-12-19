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
