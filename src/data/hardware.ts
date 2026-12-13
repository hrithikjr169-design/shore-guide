export type UnitScope = "Boat-mounted Unit" | "Shore Station";
export type BusCategory = "UART2" | "I2C" | "SPI" | "GPIO" | "Power";

export interface HardwarePinoutEntry {
  id: string;
  unit: UnitScope;
  component: string;
  role: string;
  bus: BusCategory;
  voltage: string;
  is3v3Critical?: boolean;
  pins: Array<{ signal: string; esp32Pin: string; note?: string }>;
  notes: string;
}

export const HARDWARE_PINOUTS: HardwarePinoutEntry[] = [
  {
    id: "wearable-mcu",
    unit: "Boat-mounted Unit",
    component: "ESP32 DevKit V1",
    role: "Primary MCU & Navigation Processor",
    bus: "Power",
    voltage: "5V VIN / 3.3V Logic",
    pins: [
      { signal: "VIN", esp32Pin: "MT3608 VOUT (+5.0V)", note: "Trim boost converter before connecting" },
      { signal: "3V3", esp32Pin: "3.3V Regulated Rail", note: "Supplies SX1278 LoRa & I2C bus" },
      { signal: "GND", esp32Pin: "Common Ground", note: "Shared across battery, sensors, LoRa" },
    ],
    notes: "Runs C/C++ Arduino firmware: NMEA GPS parsing, Haversine & bearing math, MPU6050 proposed boat damage and immobility detection, and LoRa packet TX.",
  },
  {
    id: "wearable-gps",
    unit: "Boat-mounted Unit",
    component: "NEO-6M GPS Module",
    role: "Latitude / Longitude Acquisition",
    bus: "UART2",
    voltage: "3.3V – 5V (3.3V logic)",
    pins: [
      { signal: "Module TXD", esp32Pin: "GPIO16 (RX2)", note: "9600 baud NMEA stream into ESP32" },
      { signal: "Module RXD", esp32Pin: "GPIO17 (TX2)", note: "Configuration / UBX commands" },
      { signal: "VCC / GND", esp32Pin: "3.3V or 5V / GND", note: "Ceramic patch antenna facing sky" },
    ],
    notes: "Parsed via TinyGPS++. When fix is temporarily lost, firmware falls back to last stored valid coordinates with STORED position flag.",
  },
  {
    id: "wearable-compass",
    unit: "Boat-mounted Unit",
    component: "QMC5883L Digital Compass",
    role: "Magnetic Heading H Measurement",
    bus: "I2C",
    voltage: "3.3V",
    pins: [
      { signal: "SDA", esp32Pin: "GPIO21", note: "Shared I2C bus (Addr 0x0D)" },
      { signal: "SCL", esp32Pin: "GPIO22", note: "Shared I2C bus" },
      { signal: "VCC / GND", esp32Pin: "3.3V / GND", note: "Mount away from battery & buzzer magnet" },
    ],
    notes: "Requires hard/soft-iron calibration offset and local magnetic declination compensation for accurate relative turn angle δ.",
  },
  {
    id: "wearable-imu",
    unit: "Boat-mounted Unit",
    component: "MPU6050 Accelerometer + Gyro",
    role: "Suspected Boat Damage / Capsize & Immobility",
    bus: "I2C",
    voltage: "3.3V",
    pins: [
      { signal: "SDA", esp32Pin: "GPIO21", note: "Shared I2C bus (Addr 0x68)" },
      { signal: "SCL", esp32Pin: "GPIO22", note: "Shared I2C bus" },
      { signal: "VCC / GND", esp32Pin: "3.3V / GND", note: "AD0 tied LOW → 0x68" },
    ],
    notes: "Proposed detection of severe impact or sustained abnormal tilt; thresholds require calibration and sea trials.",
  },
  {
    id: "wearable-oled",
    unit: "Boat-mounted Unit",
    component: '0.96" I2C OLED (SSD1306)',
    role: "Fisherman Guidance Arrow & Status UI",
    bus: "I2C",
    voltage: "3.3V",
    pins: [
      { signal: "SDA", esp32Pin: "GPIO21", note: "Shared I2C bus (Addr 0x3C)" },
      { signal: "SCL", esp32Pin: "GPIO22", note: "Shared I2C bus" },
      { signal: "VCC / GND", esp32Pin: "3.3V / GND", note: "128×64 monochrome display" },
    ],
    notes: "Displays shore direction arrow (δ), distance to shore, GPS fix indicator ('Waiting for GPS' / 'No GPS fix'), and active alert state.",
  },
  {
    id: "wearable-lora",
    unit: "Boat-mounted Unit",
    component: "SX1278 LoRa Transceiver (433 MHz)",
    role: "Long-Range Emergency & Telemetry Link",
    bus: "SPI",
    voltage: "3.3V ONLY (NEVER 5V)",
    is3v3Critical: true,
    pins: [
      { signal: "SCK", esp32Pin: "GPIO18", note: "VSPI Clock" },
      { signal: "MISO", esp32Pin: "GPIO19", note: "VSPI MISO" },
      { signal: "MOSI", esp32Pin: "GPIO23", note: "VSPI MOSI" },
      { signal: "SS / NSS", esp32Pin: "GPIO5", note: "SPI Chip Select" },
      { signal: "RST", esp32Pin: "GPIO4", note: "Hardware Reset" },
      { signal: "DIO0", esp32Pin: "GPIO27", note: "TX/RX Done Interrupt" },
      { signal: "VCC", esp32Pin: "3.3V ONLY", note: "5V permanently damages SX1278" },
    ],
    notes: "CRITICAL: 3.3V supply only. Antenna MUST be attached before transmitting to avoid RF power amplifier damage.",
  },
  {
    id: "wearable-sos",
    unit: "Boat-mounted Unit",
    component: "SOS Push Button",
    role: "Manual Distress Trigger",
    bus: "GPIO",
    voltage: "3.3V Internal Pull-up",
    pins: [
      { signal: "Switch Pin 1", esp32Pin: "GPIO32", note: "Configured INPUT_PULLUP" },
      { signal: "Switch Pin 2", esp32Pin: "GND", note: "Active LOW when pressed" },
    ],
    notes: "Debounced digital input. Pressing pulls GPIO32 to GND and triggers immediate local alarm + LoRa SOS packet.",
  },
  {
    id: "wearable-indicators",
    unit: "Boat-mounted Unit",
    component: "Local Buzzer & Status LED",
    role: "Audio/Visual Fisherman Alerts",
    bus: "GPIO",
    voltage: "3.3V GPIO Output",
    pins: [
      { signal: "Buzzer (+)", esp32Pin: "GPIO26", note: "Corrected from input-only GPIO36" },
      { signal: "LED Anode", esp32Pin: "GPIO25", note: "Via current-limiting resistor" },
      { signal: "Return (-)", esp32Pin: "GND", note: "Common ground" },
    ],
    notes: "Hardware Errata Fix: Buzzer moved to GPIO26 because GPIO36 on ESP32 is input-only and cannot drive a buzzer.",
  },
  {
    id: "wearable-power",
    unit: "Boat-mounted Unit",
    component: "3.7V Li-ion + TP4056 + MT3608",
    role: "Portable Battery Power & 5V Boost Stage",
    bus: "Power",
    voltage: "3.7V Cell → 5.0V Regulated",
    pins: [
      { signal: "Li-ion Cell", esp32Pin: "TP4056 B+ / B-", note: "Charge & over-discharge protection" },
      { signal: "TP4056 OUT+/-", esp32Pin: "MT3608 IN+/-", note: "Protected battery bus" },
      { signal: "MT3608 OUT+", esp32Pin: "ESP32 VIN (5.0V)", note: "Verify 5.0V with multimeter first" },
    ],
    notes: "Keep Li-ion battery physically separated from QMC5883L compass to prevent magnetic distortion.",
  },
  {
    id: "shore-lora",
    unit: "Shore Station",
    component: "SX1278 LoRa Receiver + Antenna",
    role: "Shore-Side Packet Reception",
    bus: "SPI",
    voltage: "3.3V ONLY (NEVER 5V)",
    is3v3Critical: true,
    pins: [
      { signal: "SCK / MISO / MOSI", esp32Pin: "GPIO18 / GPIO19 / GPIO23", note: "Shared VSPI pin mapping" },
      { signal: "SS / RST / DIO0", esp32Pin: "GPIO5 / GPIO4 / GPIO27", note: "Interrupt-driven RX" },
      { signal: "ANT", esp32Pin: "External SMA / Helical Antenna", note: "Elevated coastal mount" },
    ],
    notes: "Receives alert & position packets from multiple boat-mounted nodes and forwards them to the shore ESP32.",
  },
  {
    id: "shore-esp32",
    unit: "Shore Station",
    component: "ESP32 Receiver Interface",
    role: "LoRa Decoder & Local Shore Alarm",
    bus: "UART2",
    voltage: "5V USB / Supply",
    pins: [
      { signal: "Status LED", esp32Pin: "GPIO25", note: "Packet RX & active alert blink" },
      { signal: "Alert Buzzer", esp32Pin: "GPIO26", note: "Shore station audible siren" },
      { signal: "USB / UART0", esp32Pin: "Raspberry Pi (/dev/ttyUSB0)", note: "115200 baud packet stream to Pi server" },
    ],
    notes: "Powered from stable 5V supply or Raspberry Pi USB port; decodes SX1278 LoRa packets and streams them to the Pi controller.",
  },
  {
    id: "shore-pi",
    unit: "Shore Station",
    component: "Raspberry Pi Main Controller",
    role: "Central Web Server, SSE Stream & Rescue Log",
    bus: "Power",
    voltage: "5V Official PSU (USB-C / Micro-USB)",
    pins: [
      { signal: "USB Host / UART", esp32Pin: "/dev/ttyUSB0 (115200 baud)", note: "Reads ESP32 Shore Receiver via pi_lora_bridge.py" },
      { signal: "LAN / Wi-Fi AP", esp32Pin: "Port 3000 (HTTP + SSE)", note: "Serves dashboard to shore operator screens" },
      { signal: "Local Display / Audio", esp32Pin: "HDMI + Audio Out", note: "Runs kiosk dashboard & emergency siren" },
    ],
    notes: "Hosts the Node.js monitoring backend, persists alert/rescue logs, broadcasts real-time SSE updates, and coordinates multi-device tracking.",
  },
];

export interface BomItem {
  component: string;
  qty: string;
  unit: string;
  estCostInr: number;
  notes: string;
}

export const PROTOTYPE_BOM: BomItem[] = [
  { component: "ESP32 DevKit V1 (30-pin)", qty: "2", unit: "Boat + Shore", estCostInr: 850, notes: "Dual-core MCU + Wi-Fi/BLE/SPI/I2C/UART" },
  { component: "SX1278 433MHz LoRa Modules + Antennas", qty: "2", unit: "Boat + Shore", estCostInr: 1100, notes: "3.3V ONLY RF transceivers" },
  { component: "NEO-6M GPS Module w/ Ceramic Antenna", qty: "1", unit: "Boat-mounted", estCostInr: 650, notes: "UART2 NMEA position acquisition" },
  { component: '0.96" SSD1306 I2C OLED Display', qty: "1", unit: "Boat-mounted", estCostInr: 320, notes: "128×64 sunlit-readable guidance UI" },
  { component: "MPU6050 6-Axis IMU Module", qty: "1", unit: "Boat-mounted", estCostInr: 220, notes: "Proposed boat damage / capsize detection" },
  { component: "QMC5883L 3-Axis Magnetometer", qty: "1", unit: "Boat-mounted", estCostInr: 230, notes: "Digital heading compass" },
  { component: "3.7V Li-ion Cell + TP4056 + MT3608 Boost", qty: "1 set", unit: "Boat-mounted", estCostInr: 480, notes: "Portable battery & 5V regulated rail" },
  { component: "SOS Switch, Buzzer, LEDs, Perfboard & Wiring", qty: "1 set", unit: "Boat + Shore", estCostInr: 450, notes: "Indicators, resistors, jumpers" },
  { component: "Protective Enclosure & Mounting Hardware", qty: "1 set", unit: "Boat + Shore", estCostInr: 700, notes: "Phase 1 splash-resistant housing" },
];

export interface ChecklistItem {
  id: string;
  title: string;
  category: "Power" | "RF" | "Sensors" | "Firmware";
  critical: boolean;
  detail: string;
}

export const PRE_POWER_CHECKLIST: ChecklistItem[] = [
  {
    id: "chk-lora-3v3",
    title: "Verify SX1278 LoRa VCC is strictly 3.3V (NEVER 5V)",
    category: "Power",
    critical: true,
    detail: "Measure ESP32 3V3 pin before inserting SX1278 modules on both Boat and Shore boards.",
  },
  {
    id: "chk-mt3608",
    title: "Adjust MT3608 boost converter to 5.0V before connecting ESP32",
    category: "Power",
    critical: true,
    detail: "Connect 3.7V Li-ion → TP4056 → MT3608 with ESP32 disconnected and trim potentiometer to 5.00V ± 0.05V.",
  },
  {
    id: "chk-antenna",
    title: "Confirm antennas are attached to both SX1278 modules before TX",
    category: "RF",
    critical: true,
    detail: "Transmitting without an antenna causes high SWR reflection that can permanently damage the SX1278 output stage.",
  },
  {
    id: "chk-i2c",
    title: "Run I2C bus scanner on SDA=GPIO21, SCL=GPIO22",
    category: "Sensors",
    critical: false,
    detail: "Verify all 3 devices ACK: 0x0D (QMC5883L), 0x68 (MPU6050), and 0x3C (0.96\" OLED).",
  },
  {
    id: "chk-compass-cal",
    title: "Calibrate QMC5883L compass away from buzzer, battery & iron",
    category: "Sensors",
    critical: false,
    detail: "Perform 360° figure-eight calibration outdoors with buzzer coil and Li-ion cell kept separated from the magnetometer.",
  },
  {
    id: "chk-gpio26-32",
    title: "Verify GPIO26 buzzer output & GPIO32 SOS button pull-up",
    category: "Firmware",
    critical: false,
    detail: "Confirm buzzer uses output-capable GPIO26 (not input-only GPIO36) and pressing SOS pulls GPIO32 cleanly to GND.",
  },
];

export interface PlannedTestRow {
  testId: string;
  phase: string;
  scenario: string;
  targetMetric: string;
  measuredResult: string;
  status: "Planned — To Be Verified";
}

export const PLANNED_TEST_PROTOCOL: PlannedTestRow[] = [
  {
    testId: "PT-01",
    phase: "Bench Verification",
    scenario: "Boat-mounted I2C + UART2 Integration & OLED Arrow Guidance",
    targetMetric: "0x0D / 0x68 / 0x3C ACK; < 200 ms OLED refresh; accurate δ turn angle",
    measuredResult: "Pending bench run",
    status: "Planned — To Be Verified",
  },
  {
    testId: "PT-02",
    phase: "Bench / Drop Mat",
    scenario: "MPU6050 Severe Impact / Sustained Tilt & Manual SOS (GPIO32)",
    targetMetric: "Measure false alarms and missed simulated damage events; < 500 ms SOS packet dispatch target",
    measuredResult: "Pending bench run",
    status: "Planned — To Be Verified",
  },
  {
    testId: "PT-03",
    phase: "Line-of-Sight Land Test",
    scenario: "SX1278 433 MHz LoRa Packet Range & RSSI/SNR Decay",
    targetMetric: "Packet reception ratio ≥ 95% up to target coastal baseline",
    measuredResult: "Pending field run",
    status: "Planned — To Be Verified",
  },
  {
    testId: "PT-04",
    phase: "Coastal / Sea Trial",
    scenario: "Over-Water LoRa Path Loss, GPS Fix Recovery & Stored Fallback",
    targetMetric: "Verified coastal coverage & stored coordinate accuracy under wave motion",
    measuredResult: "To be verified in sea trials",
    status: "Planned — To Be Verified",
  },
];
