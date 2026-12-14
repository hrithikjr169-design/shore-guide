#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <ArduinoJson.h>
#include "station_config.h"
#include "radio_auth.h"
bool radioReady=false;
unsigned long lastInit=0;
String serialLine;
void startRadio(){if(RADIO_HZ>0&&LoRa.begin(RADIO_HZ)){LoRa.setTxPower(2);LoRa.enableCrc();radioReady=true;LoRa.receive();}}
void setup(){Serial.begin(115200);SPI.begin(LORA_SCK,LORA_MISO,LORA_MOSI,LORA_CS);LoRa.setPins(LORA_CS,LORA_RST,LORA_DIO0);startRadio();}
void loop(){
  if(!radioReady){if(millis()-lastInit>=10000){lastInit=millis();startRadio();}delay(2);return;}
  while(Serial.available()){
    char c=Serial.read();
    if(c=='\n'){
      uint8_t ack[24];
      if(serialLine.startsWith("ACK ")&&decodeHex(serialLine.c_str()+4,ack,24)&&LoRa.beginPacket()){
        LoRa.write(ack,24);if(LoRa.endPacket()!=1)radioReady=false;else LoRa.receive();
      }
      serialLine="";
    }else if(c!='\r'){if(serialLine.length()<60)serialLine+=c;else serialLine="INVALID";}
  }
  int n=LoRa.parsePacket();
  if(n<25||n>255){while(LoRa.available())LoRa.read();delay(2);return;}
  uint8_t frame[255];int count=0;
  while(LoRa.available()&&count<255)frame[count++]=LoRa.read();
  if(count!=n)return;
  JsonDocument doc;doc["radioFrame"]=encodeHex(frame,count);doc["rssi"]=LoRa.packetRssi();doc["snr"]=LoRa.packetSnr();
  serializeJson(doc,Serial);Serial.println();
  LoRa.receive();
}
