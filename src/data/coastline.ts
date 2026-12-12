import type { CoastlineWaypoint, FishermanUnit } from "@/types/telemetry";

/**
 * Thiruvananthapuram / Muttathara - Vizhinjam coastline polyline for the shore map.
 * Used as a regional coastal reference backdrop for Phase 1 simulation & testing.
 */
export const COASTLINE_POLYLINE: Array<[number, number]> = [
  [8.525, 76.875],
  [8.508, 76.889],
  [8.494, 76.901], // Shanghumukham
  [8.477, 76.914], // Valiyathura
  [8.462, 76.927], // Poonthura / Muttathara coast
  [8.445, 76.939], // Panathura
  [8.426, 76.953], // Kovalam
  [8.401, 76.968], // Kovalam Light
  [8.382, 76.984], // Vizhinjam
  [8.366, 77.001], // Mulloor
  [8.348, 77.018],
];

export const SHORE_WAYPOINTS: CoastlineWaypoint[] = [
  {
    id: "SHORE-01",
    name: "Muttathara / Poonthura Shore Base",
    lat: 8.462,
    lon: 76.927,
    type: "SHORE_STATION",
    description:
      "Primary SX1278 LoRa Receiver + ESP32 Shore Station & PC Command Monitor",
  },
  {
    id: "WP-SHANGHU",
    name: "Shanghumukham Coastline Ref",
    lat: 8.494,
    lon: 76.901,
    type: "COASTLINE_POINT",
    description: "Stored northern coastline waypoint in wearable flash",
  },
  {
    id: "WP-VALIYA",
    name: "Valiyathura Pier Beacon",
    lat: 8.477,
    lon: 76.914,
    type: "HARBOUR",
    description: "Coastal landing pier & emergency extraction point",
  },
  {
    id: "WP-KOVALAM",
    name: "Kovalam Coastal Point",
    lat: 8.401,
    lon: 76.968,
    type: "COASTLINE_POINT",
    description: "Southern coastline reference waypoint",
  },
  {
    id: "WP-VIZHINJAM",
    name: "Vizhinjam Fishing Harbour",
    lat: 8.382,
    lon: 76.984,
    type: "HARBOUR",
    description: "Preset deep-water fishing harbour destination",
  },
];

export function createInitialFleet(nowMs = Date.now()): FishermanUnit[] {
  return [
    {
      id: "SG-NODE-01",
      fisherman: "Unit Alpha (Wearable #1)",
      boatName: "FV Sagar-04",
      lat: 8.4465,
      lon: 76.8985,
      storedLat: 8.4465,
      storedLon: 76.8985,
      positionFlag: "CURRENT_FIX",
      gpsValid: true,
      lastFixTs: nowMs - 2000,
      lastPacketTs: nowMs - 1500,
      headingDeg: 42,
      speedKnots: 1.8,
      batteryV: 3.96,
      batteryPct: 84,
      rssiDbm: -74,
      snrDb: 8.5,
      alertType: "NONE",
      accelG: 1.02,
      immobileSeconds: 0,
      trail: [
        { lat: 8.441, lon: 76.892, ts: nowMs - 180000 },
        { lat: 8.4435, lon: 76.895, ts: nowMs - 120000 },
        { lat: 8.4452, lon: 76.897, ts: nowMs - 60000 },
        { lat: 8.4465, lon: 76.8985, ts: nowMs - 2000 },
      ],
      sourceLabel: "Simulated Wearable",
    },
    {
      id: "SG-NODE-02",
      fisherman: "Unit Bravo (Wearable #2)",
      boatName: "FV Matsya-11",
      lat: 8.422,
      lon: 76.914,
      storedLat: 8.422,
      storedLon: 76.914,
      positionFlag: "CURRENT_FIX",
      gpsValid: true,
      lastFixTs: nowMs - 4000,
      lastPacketTs: nowMs - 3000,
      headingDeg: 68,
      speedKnots: 1.1,
      batteryV: 3.84,
      batteryPct: 68,
      rssiDbm: -83,
      snrDb: 6.2,
      alertType: "NONE",
      accelG: 1.05,
      immobileSeconds: 0,
      trail: [
        { lat: 8.419, lon: 76.909, ts: nowMs - 180000 },
        { lat: 8.4204, lon: 76.911, ts: nowMs - 120000 },
        { lat: 8.4212, lon: 76.9125, ts: nowMs - 60000 },
        { lat: 8.422, lon: 76.914, ts: nowMs - 4000 },
      ],
      sourceLabel: "Simulated Wearable",
    },
    {
      id: "SG-NODE-03",
      fisherman: "Unit Charlie (Wearable #3)",
      boatName: "FV Arabian Star",
      lat: 8.474,
      lon: 76.878,
      storedLat: 8.4732,
      storedLon: 76.8794,
      positionFlag: "STORED_LAST_KNOWN",
      gpsValid: false,
      lastFixTs: nowMs - 95000,
      lastPacketTs: nowMs - 5000,
      headingDeg: 95,
      speedKnots: 0.4,
      batteryV: 3.71,
      batteryPct: 49,
      rssiDbm: -92,
      snrDb: 3.1,
      alertType: "NONE",
      accelG: 0.99,
      immobileSeconds: 18,
      trail: [
        { lat: 8.471, lon: 76.883, ts: nowMs - 240000 },
        { lat: 8.4724, lon: 76.881, ts: nowMs - 170000 },
        { lat: 8.4732, lon: 76.8794, ts: nowMs - 95000 },
      ],
      sourceLabel: "Simulated Wearable (GPS Occluded)",
    },
    {
      id: "SG-NODE-04",
      fisherman: "Unit Delta (Wearable #4)",
      boatName: "FV DeepBlue-02",
      lat: 8.393,
      lon: 76.935,
      storedLat: 8.393,
      storedLon: 76.935,
      positionFlag: "CURRENT_FIX",
      gpsValid: true,
      lastFixTs: nowMs - 3000,
      lastPacketTs: nowMs - 2500,
      headingDeg: 18,
      speedKnots: 2.3,
      batteryV: 4.08,
      batteryPct: 94,
      rssiDbm: -88,
      snrDb: 4.8,
      alertType: "NONE",
      accelG: 1.01,
      immobileSeconds: 0,
      trail: [
        { lat: 8.387, lon: 76.932, ts: nowMs - 180000 },
        { lat: 8.3895, lon: 76.9332, ts: nowMs - 120000 },
        { lat: 8.3912, lon: 76.9341, ts: nowMs - 60000 },
        { lat: 8.393, lon: 76.935, ts: nowMs - 3000 },
      ],
      sourceLabel: "Simulated Wearable",
    },
  ];
}
