#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <ArduinoJson.h>
#include "station_config.h"

bool radioReady = false;
void setup() {
  Serial.begin(115200);
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_CS);
  LoRa.setPins(LORA_CS, LORA_RST, LORA_DIO0);
  if (RADIO_HZ > 0 && LoRa.begin(RADIO_HZ)) {
    LoRa.enableCrc();
    radioReady = true;
  }
}
void loop() {
  if (!radioReady) { delay(1000); return; }
  int length = LoRa.parsePacket();
  if (length <= 0 || length > 255) { delay(2); return; }
  char frame[256];
  int n = 0;
  while (LoRa.available() && n < 255) frame[n++] = static_cast<char>(LoRa.read());
  frame[n] = 0;
  JsonDocument doc;
  if (deserializeJson(doc, frame, n) || !doc["id"].is<const char*>()) return;
  doc["rssi"] = LoRa.packetRssi();
  doc["snr"] = LoRa.packetSnr();
  serializeJson(doc, Serial);
  Serial.println();
}
