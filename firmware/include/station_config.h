#pragma once
// Set to your verified legal operating frequency in Hz, matching both radios.
// 0 deliberately disables RF until the hardware and regional rules are verified.
constexpr long RADIO_HZ = 0;
constexpr unsigned long REPORT_INTERVAL_MS = 30000;
constexpr int LORA_SCK = 18, LORA_MISO = 19, LORA_MOSI = 23;
constexpr int LORA_CS = 5, LORA_RST = 14, LORA_DIO0 = 26;
constexpr int GPS_RX = 16, GPS_TX = 17;
constexpr int SOS_PIN = 27;
constexpr char DEVICE_ID[] = "SG-NODE-01";

// Configure only after wiring and calibration; negative pin means unavailable.
constexpr int WATER_PIN=-1, POWER_FAIL_PIN=-1;
constexpr bool ENABLE_MPU6050=false;
constexpr float TILT_DEGREES=65.0f, IMPACT_G=4.0f;
constexpr unsigned long TILT_HOLD_MS=5000, SOS_MIN_GAP_MS=5000;
