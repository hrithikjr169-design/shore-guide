#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <TinyGPS++.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include "station_config.h"
#include "radio_auth.h"
#include "safety_sensors.h"
SafetySensors sensors;

TinyGPSPlus gps;
HardwareSerial gnss(2);
bool radioReady=false, keyReady=false, sosLatched=false, acked=false;
uint8_t key[32], pending[8];
uint32_t boot=0,seq=0;
unsigned long lastSend=0,lastInit=0,ackStart=0;
bool awaiting=false, pendingSOS=false, urgent=false, damageLatched=false;
unsigned long jitter=0;

void startRadio(){
  if(!keyReady||RADIO_HZ<=0)return;
  radioReady=LoRa.begin(RADIO_HZ);
  if(radioReady){LoRa.setTxPower(2);LoRa.enableCrc();LoRa.receive();}
}
void setup(){
  Serial.begin(115200);gnss.begin(9600,SERIAL_8N1,GPS_RX,GPS_TX);
  pinMode(SOS_PIN,INPUT_PULLUP);
  SPI.begin(LORA_SCK,LORA_MISO,LORA_MOSI,LORA_CS);LoRa.setPins(LORA_CS,LORA_RST,LORA_DIO0);
  keyReady=decodeHex(RADIO_KEY_HEX,key,32);
  Preferences prefs;
  if(keyReady&&prefs.begin("sg-radio",false)){
    const uint32_t prev=prefs.getUInt("boot",0);
    if(prev==UINT32_MAX||prefs.putUInt("boot",prev+1)!=sizeof(uint32_t))keyReady=false;
    else boot=prev+1;
    prefs.end();
  }else keyReady=false;
  sensors.begin();
  jitter=esp_random()%5000;
  startRadio();
  Serial.println("Shore Guide prototype; RF requires provisioned key and frequency");
}
void loop(){
  while(gnss.available())gps.encode(gnss.read());
  const unsigned long now=millis();
  if(!radioReady&&now-lastInit>=10000){lastInit=now;startRadio();}
  sensors.sample();
  if(sensors.damage()&&!damageLatched){damageLatched=true;urgent=true;}
  if(digitalRead(SOS_PIN)==LOW&&!sosLatched){sosLatched=true;acked=false;urgent=true;}
  if(awaiting&&radioReady){
    const int n=LoRa.parsePacket();
    if(n==24){
      uint8_t ack[24];for(int i=0;i<24;i++)ack[i]=LoRa.read();
      uint8_t msg[11]={'A','C','K'},tag[16];memcpy(msg+3,pending,8);
      if(sameTag(ack,pending,8)&&signRadio(key,msg,11,tag)&&sameTag(ack+8,tag,16)){
        awaiting=false;if(pendingSOS)acked=true;Serial.println("Authenticated Pi archive ACK");
      }
    }else while(LoRa.available())LoRa.read();
    if(now-ackStart>3500)awaiting=false;
  }
  // Minimum spacing and normal interval must be checked against regional duty-cycle limits.
  const unsigned long interval=urgent?SOS_MIN_GAP_MS:REPORT_INTERVAL_MS+jitter;
  if(awaiting||now-lastSend<interval){delay(2);return;}
  lastSend=now;urgent=false;jitter=esp_random()%5000;
  JsonDocument doc;doc["id"]=DEVICE_ID;
  const bool hasFix=gps.location.isValid();
  const unsigned long age=hasFix?gps.location.age():0;
  const bool fresh=hasFix&&age<=15000;
  doc["positionFlag"]=fresh?"CUR":hasFix?"STR":"NOFIX";
  doc["gpsValid"]=fresh;
  doc["alert"]=sosLatched?"SOS":damageLatched?"BOAT_DAMAGE_SUSPECTED":"NONE";
  sensors.append(doc);
  if(sosLatched||damageLatched)doc["eventId"]=String(boot);
  if(hasFix){doc["lat"]=gps.location.lat();doc["lon"]=gps.location.lng();doc["fixAgeMs"]=age;}
  if(fresh&&gps.speed.isValid()&&gps.speed.age()<=15000)doc["speedKnots"]=gps.speed.knots();
  if(fresh&&gps.course.isValid()&&gps.course.age()<=15000&&gps.speed.isValid()&&gps.speed.age()<=15000&&gps.speed.knots()>0.5&&gps.course.deg()<360)doc["heading"]=gps.course.deg();
  if(gps.satellites.isValid()&&gps.satellites.age()<=15000)doc["satellites"]=gps.satellites.value();
  if(gps.hdop.isValid()&&gps.hdop.age()<=15000)doc["hdop"]=gps.hdop.hdop();
  if(measureJson(doc)>230){doc.remove("hdop");doc.remove("satellites");}
  if(measureJson(doc)>230){doc.remove("heading");doc.remove("speedKnots");}
  if(measureJson(doc)>230||seq==UINT32_MAX)return;
  char payload[231];const size_t n=serializeJson(doc,payload,sizeof(payload));
  Serial.println(payload);
  if(!radioReady)return;
  // Frame = boot counter (4) + sequence (4) + JSON + 16-byte HMAC.
  uint8_t frame[255];write32(frame,boot);write32(frame+4,++seq);memcpy(frame+8,payload,n);
  if(!signRadio(key,frame,8+n,frame+8+n))return;
  if(LoRa.beginPacket()){
    LoRa.write(frame,n+24);
    if(LoRa.endPacket()==1){
      memcpy(pending,frame,8);pendingSOS=sosLatched;awaiting=true;ackStart=millis();LoRa.receive();
    }else radioReady=false;
  }else radioReady=false;
  if(sosLatched)Serial.println(acked?"SOS archived previously; not rescue confirmation":"SOS awaiting Pi archive ACK");
}
