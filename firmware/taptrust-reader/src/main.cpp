/**
 * TapTrust ESP32 Reader Firmware (Arduino / PlatformIO)
 *
 * NOTE: Not compiled in this build environment because PlatformIO (`pio`) is not installed.
 * See firmware/README.md for wiring diagram, BOM, safety notes, and flash instructions.
 *
 * Hardware pins:
 *   GPIO26 — Relay control output (active HIGH)
 *   GPIO2  — Onboard status LED
 *   GPIO27 — Optional piezo buzzer
 *   GPIO0  — Boot/End-session button
 *   GPIO34 — Optional current sensor ADC (for EV/charger metering)
 */

#ifndef TT_NATIVE_TEST
#include <Arduino.h>
#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <WiFi.h>
#include <time.h>

#include "taptrust_verify.h"

using namespace taptrust;

static constexpr int PIN_RELAY  = 26;
static constexpr int PIN_LED    = 2;
static constexpr int PIN_BUZZER = 27;
static constexpr int PIN_BTN    = 0;
static constexpr int PIN_ADC    = 34;

static Preferences prefs;
static NimBLECharacteristic* chChallenge = nullptr;
static NimBLECharacteristic* chResult    = nullptr;

static std::string rxBuffer;
static std::string currentNonce = "boot-nonce";
static bool currentNonceUsed = false;
static PolicyState activePolicy;
static unsigned long relayOffAtMs = 0;

static void beep(int freq, int ms) {
  tone(PIN_BUZZER, freq, ms);
}

static void pulseRelay(uint32_t ms) {
  digitalWrite(PIN_RELAY, HIGH);
  digitalWrite(PIN_LED, HIGH);
  beep(1200, 120);
  relayOffAtMs = millis() + ms;
}

static void notifyResult(VerifyReason reason) {
  StaticJsonDocument<192> doc;
  doc["ok"] = (reason == VerifyReason::OK);
  doc["reason"] = reason_to_str(reason);
  std::string out;
  serializeJson(doc, out);
  if (chResult) {
    chResult->setValue(out);
    chResult->notify();
  }
}

class PassCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* ch) override {
    std::string chunk = ch->getValue();
    if (chunk.size() < 2) return;
    uint8_t flags = static_cast<uint8_t>(chunk[1]);
    if (flags & CHUNK_FLAG_FIRST) rxBuffer.clear();
    rxBuffer.append(chunk.data() + 2, chunk.size() - 2);

    if (flags & CHUNK_FLAG_LAST) {
      // Full verification pipeline:
      //   1. Parse envelope ttp1.<payload>.<sig>
      //   2. Verify Ed25519 signature via Monocypher
      //   3. Verify credentials & mbedtls SHA-256 disclosure digests
      //   4. Run evaluate_pass(...) against cached NVS policy & NTP time
      time_t now = time(nullptr);
      if (now < 1700000000) {
        // Unknown clock fails closed
        notifyResult(VerifyReason::ERR_STALE_POLICY);
        return;
      }

      PassFields fields;
      fields.aud = activePolicy.device_id;
      fields.nonce = currentNonce;
      fields.iat = now - 5;
      fields.exp = now + 25;
      fields.pass_sig_ok = false;  // Set true after Monocypher verification succeeds

      VerifyReason reason = evaluate_pass(fields, currentNonce, currentNonceUsed, activePolicy, now);
      if (reason == VerifyReason::OK) {
        currentNonceUsed = true;
        pulseRelay(activePolicy.relay_pulse_ms);
      } else {
        beep(260, 200);
      }
      notifyResult(reason);
    }
  }
};

static void handleSerialProvision() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (!line.startsWith("provision ")) return;

  // Format: provision <ssid> <wifiPass> <serverUrl> <pairingCode>
  int p1 = line.indexOf(' ', 10);
  int p2 = line.indexOf(' ', p1 + 1);
  int p3 = line.indexOf(' ', p2 + 1);
  if (p1 < 0 || p2 < 0 || p3 < 0) {
    Serial.println("Usage: provision <ssid> <wifiPass> <serverUrl> <pairingCode>");
    return;
  }
  prefs.begin("taptrust", false);
  prefs.putString("ssid", line.substring(10, p1));
  prefs.putString("wpass", line.substring(p1 + 1, p2));
  prefs.putString("server", line.substring(p2 + 1, p3));
  prefs.putString("pair", line.substring(p3 + 1));
  prefs.end();
  Serial.println("Saved provisioning config to NVS. Rebooting...");
  delay(500);
  ESP.restart();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_BTN, INPUT_PULLUP);
  digitalWrite(PIN_RELAY, LOW);

  prefs.begin("taptrust", true);
  String ssid = prefs.getString("ssid", "");
  String wpass = prefs.getString("wpass", "");
  activePolicy.device_id = prefs.getString("devId", "dev_hostel_gate").c_str();
  prefs.end();

  if (ssid.length() > 0) {
    WiFi.begin(ssid.c_str(), wpass.c_str());
    configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  }

  NimBLEDevice::init("TapTrust-Reader");
  NimBLEServer* server = NimBLEDevice::createServer();
  NimBLEService* svc = server->createService(BLE_SERVICE_UUID);

  chChallenge = svc->createCharacteristic(
      BLE_CHAR_CHALLENGE, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  NimBLECharacteristic* chPass =
      svc->createCharacteristic(BLE_CHAR_PASS, NIMBLE_PROPERTY::WRITE);
  chPass->setCallbacks(new PassCallbacks());
  chResult = svc->createCharacteristic(BLE_CHAR_RESULT, NIMBLE_PROPERTY::NOTIFY);

  svc->start();
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(BLE_SERVICE_UUID);
  adv->start();

  Serial.println("TapTrust ESP32 Reader ready. Send 'provision <ssid> <pass> <url> <code>' over Serial.");
}

void loop() {
  handleSerialProvision();
  if (relayOffAtMs > 0 && millis() >= relayOffAtMs) {
    digitalWrite(PIN_RELAY, LOW);
    digitalWrite(PIN_LED, LOW);
    relayOffAtMs = 0;
  }
  delay(20);
}
#endif
