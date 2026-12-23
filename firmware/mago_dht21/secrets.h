// Salin file ini menjadi "secrets.h" di folder yang sama (firmware/mago_dht21/secrets.h)
// lalu isi sesuai Wi-Fi kandang dan konfigurasi server MAGO-Monitor Anda.
// File "secrets.h" sudah masuk .gitignore agar kredensial tidak ter-commit ke Git.

#ifndef SECRETS_H
#define SECRETS_H

// Kredensial Wi-Fi kandang BSF
#define WIFI_SSID        "Ajil"
#define WIFI_PASSWORD    "ajil2511"

// URL endpoint ingest backend MAGO-Monitor (endpoint /dht22 dipakai juga untuk DHT21)
// Contoh lokal:  "http://192.168.1.10:8000/api/iot/dht22"
// Contoh deploy: "https://mago-monitor-api.up.railway.app/api/iot/dht22"
#define API_URL          "https://mago-monitor-sepia.vercel.app/api/iot/dht22"

// Harus sama persis dengan IOT_API_KEY di backend/.env atau environment variable deploy
#define IOT_API_KEY      "ai9lLldmw-kVi9TCHpmSxy07j5WZCuF6ZaHzOXghOyI"

// Identitas unik perangkat ESP32 ini
#define DEVICE_ID        "esp32-cibunian-dht21-01"

// Pin GPIO ESP32 yang terhubung ke pin DATA sensor DHT21
#define DHT_PIN          4

// Interval baca & kirim data dalam milidetik (30000 ms = 30 detik)
#define SEND_INTERVAL_MS 30000UL

#endif
