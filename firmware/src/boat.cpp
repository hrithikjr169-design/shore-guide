#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <TinyGPS++.h>
#include <ArduinoJson.h>
#include "station_config.h"

TinyGPSPlus gps;
HardwareSerial gnss(2);
bool radioReady = false;
unsigned long lastSend = 0;
bool sosLatched = false;

void setup() {
  Serial.begin(115200);
  gnss.begin(9600, SERIAL_8N1, GPS_RX, GPS_TX);
  pinMode(SOS_PIN, INPUT_PULLUP);
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_CS);
  LoRa.setPins(LORA_CS, LORA_RST, LORA_DIO0);
  if (RADIO_HZ > 0 && LoRa.begin(RADIO_HZ)) {
    LoRa.setTxPower(2);
    LoRa.enableCrc();
    radioReady = true;
  }
  Serial.println(radioReady ? "Radio ready" : "RF disabled or unavailable; USB diagnostic only");
}

void loop() {
  while (gnss.available()) gps.encode(gnss.read());
  if (digitalRead(SOS_PIN) == LOW) sosLatched = true;
  const unsigned long now = millis();
  if (now - lastSend < REPORT_INTERVAL_MS) { delay(2); return; }
  lastSend = now;
  JsonDocument doc;
  doc["id"] = DEVICE_ID;
  const bool hasFix = gps.location.isValid();
  const unsigned long age = hasFix ? gps.location.age() : 0;
  const bool fresh = hasFix && age <= 15000;
  doc["positionFlag"] = fresh ? "CURRENT_FIX" : hasFix ? "STORED_LAST_KNOWN" : "NO_FIX";
  doc["gpsValid"] = fresh;
  doc["alert"] = sosLatched ? "SOS" : "NONE";
  if (hasFix) {
    doc["lat"] = gps.location.lat();
    doc["lon"] = gps.location.lng();
    doc["fixAgeMs"] = age;
  }
  if (fresh && gps.speed.isValid() && gps.speed.age() <= 15000) doc["speedKnots"] = gps.speed.knots();
  if (fresh && gps.course.isValid() && gps.course.age() <= 15000 && gps.speed.isValid() && gps.speed.knots() > 0.5) doc["heading"] = gps.course.deg();
  if (gps.satellites.isValid() && gps.satellites.age() <= 15000) doc["satellites"] = gps.satellites.value();
  if (gps.hdop.isValid() && gps.hdop.age() <= 15000) doc["hdop"] = gps.hdop.hdop();
  // Compact JSON within the SX127x payload limit. Drop optional quality fields if necessary.
  if (measureJson(doc) > 255) { doc.remove("hdop"); doc.remove("satellites"); }
  if (measureJson(doc) > 255) { doc.remove("heading"); doc.remove("speedKnots"); }
  if (measureJson(doc) > 255) return;
  char frame[256];
  const size_t size = serializeJson(doc, frame, sizeof(frame));
  Serial.println(frame);
  if (radioReady && LoRa.beginPacket()) {
    LoRa.write(reinterpret_cast<const uint8_t*>(frame), size);
    LoRa.endPacket();
  }
}
