export interface SystemStage {
  stage: number;
  title: string;
  shortTitle: string;
  summary: string;
  inputs: string[];
  processing: string;
  outputs: string[];
}

export const SIX_STAGE_FLOW: SystemStage[] = [
  {
    stage: 1,
    title: "Data Acquisition",
    shortTitle: "Acquisition",
    summary:
      "Boat-mounted sensors continuously sample satellite coordinates, 3-axis magnetic heading, 6-axis motion/acceleration, and the GPIO32 manual SOS switch.",
    inputs: ["NEO-6M GPS NMEA (UART2)", "QMC5883L Compass (I2C)", "MPU6050 IMU (I2C)", "SOS Push Button (GPIO32)"],
    processing: "Hardware sampling & NMEA sentence decoding via TinyGPS++ on ESP32.",
    outputs: ["Raw lat/lon & fix validity", "Raw heading H_raw", "3-axis accel magnitude |a|", "SOS button state"],
  },
  {
    stage: 2,
    title: "Data Processing",
    shortTitle: "Processing",
    summary:
      "ESP32 filters compass noise, applies magnetic declination and calibration offsets, updates stored fallback coordinates, and computes shore geometry.",
    inputs: ["Valid or stored lat/lon", "Stored coastline/harbour coordinates", "Calibrated heading H"],
    processing: "Haversine great-circle distance, initial bearing θ, and turn angle δ = (θ − H + 360°) mod 360°.",
    outputs: ["Distance to nearest shore (m/km)", "Relative turn angle δ", "Current vs. Stored position flag"],
  },
  {
    stage: 3,
    title: "User Guidance",
    shortTitle: "Guidance",
    summary:
      "The 0.96\" SSD1306 OLED provides immediate, glanceable shore direction arrows, distance readouts, and explicit GPS status warnings.",
    inputs: ["Relative turn angle δ", "Shore distance", "GPS fix status"],
    processing: "Low-overhead monochrome vector rendering on 128×64 OLED display.",
    outputs: ["Directional shore arrow", "Distance & bearing readout", "'Waiting for GPS' / 'No GPS fix' notice"],
  },
  {
    stage: 4,
    title: "Emergency Alert",
    shortTitle: "Alert",
    summary:
      "Detects manual SOS press (GPIO32→GND), suspected severe impact or sustained abnormal tilt (proposed), or prolonged immobility, triggering local audio/visual cues.",
    inputs: ["SOS switch LOW", "Severe impact or sustained abnormal tilt (thresholds TBD)", "Immobility timer"],
    processing: "Proposed impact and tilt filtering with persistence checks; sea-trial validation pending.",
    outputs: ["Buzzer tone on GPIO26", "Warning LED flash on GPIO25", "Priority emergency packet trigger"],
  },
  {
    stage: 5,
    title: "Data Transmission",
    shortTitle: "Transmission",
    summary:
      "SX1278 433 MHz LoRa module transmits compact telemetry & distress packets over license-free ISM sub-GHz radio without cellular towers.",
    inputs: ["Device ID", "Lat/Lon (current or stored)", "Alert type & position flag"],
    processing: "Compact LoRa framing via SPI (SCK 18, MISO 19, MOSI 23, SS 5, RST 4, DIO0 27).",
    outputs: ["Over-the-air LoRa RF packet", "Long-range point-to-point link to shore"],
  },
  {
    stage: 6,
    title: "Rescue Coordination",
    shortTitle: "Coordination",
    summary:
      "Shore-based SX1278 + ESP32 receiver forwards decoded packets to the Raspberry Pi main controller, triggering shore alarms and updating the live rescue dashboard.",
    inputs: ["SX1278 RX packet + RSSI/SNR", "ESP32 → Raspberry Pi Serial (/dev/ttyUSB0)"],
    processing: "Raspberry Pi Node.js server persists multi-node state, calculates stored-fix age, and pushes real-time SSE alerts.",
    outputs: ["Multi-node Leaflet shore map", "Audio/visual modal alarm on Pi", "Operator acknowledge & rescue history log"],
  },
];

export interface ComparisonRow {
  technology: string;
  individualWearable: string;
  offshoreCoverage: string;
  approxCost: string;
  autoFallImmobility: string;
  shoreDirectionAid: string;
}

export const SYSTEM_COMPARISON: ComparisonRow[] = [
  {
    technology: "SHORE GUIDE (Proposed LoRa System)",
    individualWearable: "No — fixed to fishing boat",
    offshoreCoverage: "Point-to-point LoRa (sea trials to verify range)",
    approxCost: "~₹5,000 prototype setup",
    autoFallImmobility: "Proposed MPU6050 damage / capsize detection",
    shoreDirectionAid: "Yes (0.96\" OLED arrow + distance)",
  },
  {
    technology: "Boat-Mounted VHF Marine Radio",
    individualWearable: "No — stays on vessel",
    offshoreCoverage: "High (with tall vessel antenna)",
    approxCost: "₹15,000 – ₹45,000+",
    autoFallImmobility: "No (manual voice call)",
    shoreDirectionAid: "No",
  },
  {
    technology: "Satellite PLB / EPIRB Beacon",
    individualWearable: "Yes (PLB)",
    offshoreCoverage: "Global satellite network",
    approxCost: "₹25,000 – ₹65,000+ & registration",
    autoFallImmobility: "Mostly manual activation",
    shoreDirectionAid: "No personal OLED shore arrow",
  },
  {
    technology: "Cellular / GSM Mobile Phone",
    individualWearable: "Fragile in salt water",
    offshoreCoverage: "Drops rapidly past ~2–5 km from towers",
    approxCost: "Recurring SIM + rugged case",
    autoFallImmobility: "Limited",
    shoreDirectionAid: "Requires data/map connectivity",
  },
  {
    technology: "Boat-Only GPS / AIS Tracker",
    individualWearable: "No — does not follow overboard crew",
    offshoreCoverage: "AIS / GSM dependent",
    approxCost: "₹12,000 – ₹40,000",
    autoFallImmobility: "No",
    shoreDirectionAid: "Boat helm only",
  },
];

export const PROJECT_METADATA = {
  title: "SHORE GUIDE",
  subtitle: "Fishermen Rescue and Safety System",
  phaseBadge: "Phase 1 Report — October 2026",
  academicYear: "2026–2027",
  estimatedCost: "~₹5,000 per prototype setup",
  department: "Department of Electronics & Communication Engineering",
  college: "College of Engineering Muttathara (CAPE Kerala)",
  university: "APJ Abdul Kalam Technological University",
  team: [
    { name: "Afthab S S", regNo: "CEM23EC004", focus: "System Architecture & Boat-mounted Firmware" },
    { name: "Hrithik Raj D R", regNo: "CEM23EC017", focus: "LoRa RF Link & Shore Receiver Interface" },
    { name: "Neha B", regNo: "CEM23EC025", focus: "GPS/Compass Navigation Math & OLED UI" },
    { name: "Muhammed Yasin S", regNo: "CEM23EC024", focus: "MPU6050 Boat Damage Logic, Power Stage & Testing" },
  ],
  mentors: [
    { name: "Biju P", role: "Project Guide", title: "Assistant Professor, Dept. of ECE" },
    { name: "Saji Justus", role: "Project Coordinator", title: "Assistant Professor, Dept. of ECE" },
    { name: "Dr. Biju Kumar R", role: "Head of Department (HOD)", title: "Professor & HOD, Dept. of ECE" },
  ],
  challenges: [
    {
      title: "Waterproofing & Salt-Spray Protection",
      detail:
        "Marine mist and seawater corrode exposed PCB traces, USB ports, and switches. Requires conformal coating, sealed O-ring enclosures, and sealed reed/tactile switches for field deployment.",
    },
    {
      title: "Battery Life vs. Weight & Cost",
      detail:
        "Continuous GPS + OLED + LoRa polling drains compact Li-ion packs. Duty-cycling OLED wakeups, GPS sleep intervals, and event-driven LoRa TX extend endurance within the ~₹5,000 budget.",
    },
    {
      title: "Over-Water LoRa Range & Fresnel Clearance",
      detail:
        "Sea-surface wave crests, low boat antenna height, and salt-water multipath affect RF propagation. Elevated shore-station antennas and spreading factor tuning must be characterized in sea trials.",
    },
    {
      title: "GPS Fix Reliability Under Motion",
      detail:
        "Wave splash, body shielding, and cold starts delay NEO-6M lock. Firmware caches the last valid GPS fix with a STORED position flag and timestamp age so rescue teams never lose last-known coordinates.",
    },
  ],
  futureScope: [
    "Controlled coastal & open-water sea trials to measure actual packet delivery ratio, range, and GPS recovery time",
    "Shore-to-Boat ACK (acknowledgment) handshake so the fisherman sees confirmation on OLED that rescue was alerted",
    "Multi-receiver coastal relay network, LoRaWAN gateway integration, or satellite fallback for deep-sea coverage",
    "Water-immersion conductivity sensor to detect possible water ingress alongside MPU6050 motion events",
    "Custom 4-layer PCB miniaturization and IP67/IP68 fixed marine enclosure",
    "Live PC/Web rescue coordination dashboard with Web Serial & WebSocket hardware ingestion (prototyped in this app)",
  ],
};
