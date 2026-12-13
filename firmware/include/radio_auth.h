#pragma once
#include <Arduino.h>
#include <mbedtls/md.h>
#include <cstring>
#if __has_include("radio_secrets.h")
#include "radio_secrets.h"
#else
// Deliberately invalid until a unique 32-byte key is provisioned.
constexpr char RADIO_KEY_HEX[] = "";
#endif
inline int hexDigit(char c) { if(c>='0'&&c<='9')return c-'0'; if(c>='a'&&c<='f')return c-'a'+10; if(c>='A'&&c<='F')return c-'A'+10; return -1; }
inline bool decodeHex(const char* text,uint8_t* out,size_t n) {
  if(strlen(text)!=n*2)return false;
  for(size_t i=0;i<n;i++){int a=hexDigit(text[2*i]),b=hexDigit(text[2*i+1]);if(a<0||b<0)return false;out[i]=(a<<4)|b;}return true;
}
inline String encodeHex(const uint8_t* p,size_t n){const char* h="0123456789abcdef";String s;s.reserve(n*2);for(size_t i=0;i<n;i++){s+=h[p[i]>>4];s+=h[p[i]&15];}return s;}
inline void write32(uint8_t* p,uint32_t v){for(int i=3;i>=0;i--){p[i]=v&255;v>>=8;}}
inline bool signRadio(const uint8_t* key,const uint8_t* msg,size_t n,uint8_t* tag) {
  uint8_t full[32];
  if(mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),key,32,msg,n,full)!=0)return false;
  memcpy(tag,full,16);return true;
}
inline bool sameTag(const uint8_t* a,const uint8_t* b,size_t n){uint8_t d=0;for(size_t i=0;i<n;i++)d|=a[i]^b[i];return d==0;}
