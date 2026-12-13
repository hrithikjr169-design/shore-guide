#pragma once
#include <Arduino.h>
#include <Wire.h>
#include <ArduinoJson.h>
#include "station_config.h"
class SafetySensors {
  bool imuOK=false,tilt=false,impact=false,tilting=false;
  unsigned long since=0,lastRead=0;
  bool readReg(uint8_t reg,uint8_t* out,size_t n){
    Wire.beginTransmission(0x68);Wire.write(reg);
    if(Wire.endTransmission(false)!=0||Wire.requestFrom((uint8_t)0x68,(uint8_t)n)!=(int)n)return false;
    for(size_t i=0;i<n;i++)out[i]=Wire.read();return true;
  }
  bool writeReg(uint8_t reg,uint8_t v){Wire.beginTransmission(0x68);Wire.write(reg);Wire.write(v);return Wire.endTransmission()==0;}
public:
  void begin(){
    if(WATER_PIN>=0)pinMode(WATER_PIN,INPUT_PULLUP);
    if(POWER_FAIL_PIN>=0)pinMode(POWER_FAIL_PIN,INPUT_PULLUP);
    if(ENABLE_MPU6050){Wire.begin(21,22);uint8_t who=0;imuOK=readReg(0x75,&who,1)&&who==0x68&&writeReg(0x6b,0)&&writeReg(0x1c,0x10);}
  }
  void sample(){
    if(!imuOK||millis()-lastRead<20)return;
    lastRead=millis();uint8_t b[6];if(!readReg(0x3b,b,6)){imuOK=false;return;}
    float x=(int16_t)((b[0]<<8)|b[1])/4096.0f,y=(int16_t)((b[2]<<8)|b[3])/4096.0f,z=(int16_t)((b[4]<<8)|b[5])/4096.0f;
    float g=sqrtf(x*x+y*y+z*z);
    if(g>=IMPACT_G)impact=true;
    // Only interpret quasi-static gravity. Mount with calibrated +Z upright.
    if(g>0.8f&&g<1.2f){float angle=acosf(constrain(z/g,-1.0f,1.0f))*180.0f/PI;
      if(angle>=TILT_DEGREES){if(!tilting){tilting=true;since=millis();}if(millis()-since>=TILT_HOLD_MS)tilt=true;}
      else{tilting=false;tilt=false;}
    }else tilting=false;
  }
  bool damage() const {return (WATER_PIN>=0&&digitalRead(WATER_PIN)==LOW)||(imuOK&&(tilt||impact));}
  void append(JsonDocument& d) const {
    if(WATER_PIN>=0)d["w"]=digitalRead(WATER_PIN)==LOW;
    if(POWER_FAIL_PIN>=0)d["p"]=digitalRead(POWER_FAIL_PIN)==LOW;
    if(imuOK){d["t"]=tilt;d["i"]=impact;}
  }
};
