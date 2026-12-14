export type AlertType = "NONE" | "SOS_MANUAL" | "BOAT_DAMAGE_SUSPECTED" | "IMMOBILITY";

export type PositionFlag = "CURRENT_FIX" | "STORED_LAST_KNOWN" | "NO_FIX";

export type RescueStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESCUED";

export type TelemetrySourceMode = "PI_BACKEND" | "WEB_SERIAL";

export interface CoastlineWaypoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
  type: "SHORE_STATION" | "HARBOUR" | "COASTLINE_POINT";
  description: string;
}

export interface TrackPoint {
  lat: number;
  lon: number;
  ts: number;
}

export interface FishermanUnit {
  id: string;
  fisherman: string;
  boatName: string;
  lat: number;
  lon: number;
  storedLat: number;
  storedLon: number;
  positionFlag: PositionFlag;
  gpsValid: boolean;
  lastFixTs: number;
  lastPacketTs: number;
  headingDeg: number;
  speedKnots: number;
  batteryV: number;
  batteryPct: number;
  rssiDbm: number;
  snrDb: number;
  alertType: AlertType;
  accelG: number;
  immobileSeconds: number;
  trail: TrackPoint[];
  waterIngress?: boolean;
  abnormalTilt?: boolean;
  mainPowerFailure?: boolean;
  severeImpact?: boolean;
  safetySampleTs?: number;
  sourceLabel?: string;
  simulated?: boolean;
  satellites?: number;
  hdop?: number;
  batteryReported?: boolean;
  courseReported?: boolean;
  speedReported?: boolean;
}

export interface AlertEvent {
  id: string;
  deviceId: string;
  fisherman: string;
  boatName: string;
  alertType: Exclude<AlertType, "NONE">;
  lat: number;
  lon: number;
  positionFlag: PositionFlag;
  timestamp: number;
  rssiDbm: number;
  status: RescueStatus;
  source: string;
  positionTs?: number;
  eventId?: string;
  acknowledgedAt?: number;
  operatorNote?: string;
}

export interface IncomingTelemetryPacket {
  id: string;
  fisherman?: string;
  boatName?: string;
  lat?: number;
  lon?: number;
  gpsValid?: boolean;
  positionFlag?: PositionFlag;
  alert?: AlertType | "SOS" | "FALL" | "FALL_DETECTED" | "IMMOBILE" | "OK";
  heading?: number;
  speedKnots?: number;
  bat?: number;
  rssi?: number;
  snr?: number;
  accelG?: number;
  immobileSeconds?: number;
  waterIngress?: boolean;
  abnormalTilt?: boolean;
  mainPowerFailure?: boolean;
  severeImpact?: boolean;
  source?: string;
  eventId?: string;
  fixAgeMs?: number;
  satellites?: number;
  hdop?: number;
}

export interface PiControllerStatus {
  mode?: "LIVE" | "DEMO";
  hostname: string;
  platform: string;
  arch: string;
  nodeVersion: string;
  uptimeSec: number;
  totalPacketsRx: number;
  sseSubscribers: number;
  lastPacketAt: number | null;
  lastSource: string;
  autoDriftEnabled: boolean;
  driftSpeed: 1 | 2;
  persistenceEnabled: boolean;
  diskFreeBytes?: number;
}

export interface PiStateSnapshot {
  units: FishermanUnit[];
  alerts: AlertEvent[];
  controller: PiControllerStatus;
  serverTimeMs: number;
}
