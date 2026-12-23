/*
 * MAGO-Monitor — Firmware ESP32 + Sensor DHT21
 * Desa Cibunian (Tim Bolang ITB)
 *
 * Membaca suhu (°C) dan kelembapan (%) dari 1 sensor DHT21,
 * lalu mengirimkannya secara berkala via Wi-Fi (HTTP POST JSON) ke endpoint
 * POST /api/iot/dht22. Endpoint itu generik (device_id, suhu, kelembapan),
 * jadi dipakai bersama oleh DHT22 maupun DHT21 (AM2301).
 *
 * Library yang dibutuhkan di Arduino IDE:
 * - DHT sensor library by Adafruit
 * - Adafruit Unified Sensor
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>

#include "secrets.h"

#define DHT_TYPE DHT21

const unsigned long WIFI_CONNECT_TIMEOUT_MS = 15000UL;
const unsigned long HTTP_TIMEOUT_MS = 10000UL;
const int MAX_DHT_RETRIES = 3;

DHT dht(DHT_PIN, DHT_TYPE);
unsigned long lastSendMs = 0;
bool firstRun = true;

bool ensureWifiConnected() {
  if (WiFi.status() == WL_CONNECTED) {
    return true;
  }

  Serial.print("[WiFi] Menghubungkan ke ");
  Serial.println(WIFI_SSID);

  WiFi.mode(WIFI_STA);
  WiFi.disconnect(false);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startMs = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - startMs) < WIFI_CONNECT_TIMEOUT_MS) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WiFi] Terhubung! IP: ");
    Serial.println(WiFi.localIP());
    return true;
  }

  Serial.println("[WiFi] Gagal terhubung dalam batas waktu. Akan dicoba lagi pada siklus berikutnya.");
  return false;
}

bool readDht21WithRetry(float &tempC, float &humPct) {
  for (int attempt = 1; attempt <= MAX_DHT_RETRIES; attempt++) {
    humPct = dht.readHumidity();
    tempC = dht.readTemperature();  // Celsius

    if (!isnan(tempC) && !isnan(humPct)) {
      return true;
    }

    Serial.printf("[DHT21] Percobaan %d/%d gagal membaca sensor (NaN).\n", attempt, MAX_DHT_RETRIES);
    delay(2000);
  }
  return false;
}

void sendReading(float tempC, float humPct) {
  String url = String(API_URL);
  bool isHttps = url.startsWith("https://");

  String payload = "{";
  payload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"temperature_c\":" + String(tempC, 1) + ",";
  payload += "\"humidity_pct\":" + String(humPct, 1);
  payload += "}";

  Serial.print("[HTTP] Mengirim ke ");
  Serial.println(url);
  Serial.print("[HTTP] Payload: ");
  Serial.println(payload);

  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);

  bool beginOk = false;
  WiFiClient plainClient;
  WiFiClientSecure secureClient;

  if (isHttps) {
    // Catatan keamanan: setInsecure() menonaktifkan verifikasi sertifikat TLS root CA
    // agar praktis pada jaringan desa/deploy awal. Untuk keamanan produksi lebih ketat,
    // ganti dengan secureClient.setCACert(ROOT_CA_PEM) sesuai sertifikat server Anda.
    secureClient.setInsecure();
    beginOk = http.begin(secureClient, url);
  } else {
    beginOk = http.begin(plainClient, url);
  }

  if (!beginOk) {
    Serial.println("[HTTP] Gagal menginisialisasi koneksi HTTP.");
    return;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-API-Key", IOT_API_KEY);

  int statusCode = http.POST(payload);
  if (statusCode > 0) {
    String responseBody = http.getString();
    if (responseBody.length() > 180) {
      responseBody = responseBody.substring(0, 180) + "...";
    }
    Serial.printf("[HTTP] Status: %d | Respons: %s\n", statusCode, responseBody.c_str());
  } else {
    Serial.printf("[HTTP] Error koneksi (%d): %s\n", statusCode, http.errorToString(statusCode).c_str());
  }

  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println();
  Serial.println("=== MAGO-Monitor ESP32 + DHT21 ===");
  Serial.printf("Device ID : %s\n", DEVICE_ID);
  Serial.printf("DHT21 Pin : GPIO %d\n", DHT_PIN);
  Serial.printf("Interval  : %lu detik\n", SEND_INTERVAL_MS / 1000UL);

  dht.begin();
  ensureWifiConnected();
}

void loop() {
  unsigned long nowMs = millis();

  if (firstRun || (nowMs - lastSendMs) >= SEND_INTERVAL_MS) {
    firstRun = false;
    lastSendMs = nowMs;

    float tempC = NAN;
    float humPct = NAN;

    if (!readDht21WithRetry(tempC, humPct)) {
      Serial.println("[DHT21] Gagal membaca setelah 3 percobaan. Periksa kabel VCC/GND/DATA sensor.");
      return;
    }

    Serial.printf("[DHT21] Suhu: %.1f C | Kelembapan: %.1f %%\n", tempC, humPct);

    if (ensureWifiConnected()) {
      sendReading(tempC, humPct);
    }
  }

  delay(200);
}
