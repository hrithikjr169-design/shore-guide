import type { CoastlineWaypoint, FishermanUnit } from "@/types/telemetry";

export const EARTH_RADIUS_M = 6371000;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export interface HaversineBreakdown {
  distanceM: number;
  deltaPhiRad: number;
  deltaLambdaRad: number;
  a: number;
  c: number;
}

/**
 * Computes great-circle distance using the Haversine formula along with
 * intermediate terms for the navigation math visualizer.
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): HaversineBreakdown {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaPhiRad = toRadians(lat2 - lat1);
  const deltaLambdaRad = toRadians(lon2 - lon1);

  const sinDPhi = Math.sin(deltaPhiRad / 2);
  const sinDLambda = Math.sin(deltaLambdaRad / 2);

  const a =
    sinDPhi * sinDPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  const distanceM = EARTH_RADIUS_M * c;

  return {
    distanceM,
    deltaPhiRad,
    deltaLambdaRad,
    a: clampedA,
    c,
  };
}

/**
 * Computes initial forward azimuth (bearing theta) from point 1 to point 2 in degrees [0, 360).
 */
export function initialBearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const deltaLambda = toRadians(lon2 - lon1);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);

  return normalizeAngle(toDegrees(Math.atan2(y, x)));
}

/**
 * Applies calibration offset and local magnetic declination to raw QMC5883L heading.
 */
export function calibratedHeadingDeg(
  rawHeadingDeg: number,
  calibrationOffsetDeg: number,
  magneticDeclinationDeg: number
): number {
  return normalizeAngle(
    rawHeadingDeg + calibrationOffsetDeg + magneticDeclinationDeg
  );
}

/**
 * Computes relative turn angle delta = (theta - H + 360) mod 360.
 */
export function relativeTurnAngleDeg(
  bearingThetaDeg: number,
  compassHeadingHDeg: number
): number {
  return normalizeAngle(bearingThetaDeg - compassHeadingHDeg);
}

export interface TurnGuidance {
  label: string;
  shortLabel: string;
  signedAngleDeg: number;
}

export function getTurnGuidance(deltaDeg: number): TurnGuidance {
  const d = normalizeAngle(deltaDeg);
  const signedAngleDeg = d > 180 ? d - 360 : d;

  if (d <= 15 || d >= 345) {
    return { label: "Steer Straight Toward Shore", shortLabel: "AHEAD", signedAngleDeg };
  }
  if (d > 15 && d <= 55) {
    return { label: "Bear Slightly Right", shortLabel: "SLIGHT R", signedAngleDeg };
  }
  if (d > 55 && d <= 125) {
    return { label: "Turn Right Toward Shore", shortLabel: "TURN R", signedAngleDeg };
  }
  if (d > 125 && d < 165) {
    return { label: "Sharp Turn Right", shortLabel: "SHARP R", signedAngleDeg };
  }
  if (d >= 165 && d <= 195) {
    return { label: "Turn Around (180°)", shortLabel: "U-TURN", signedAngleDeg };
  }
  if (d > 195 && d < 235) {
    return { label: "Sharp Turn Left", shortLabel: "SHARP L", signedAngleDeg };
  }
  if (d >= 235 && d < 305) {
    return { label: "Turn Left Toward Shore", shortLabel: "TURN L", signedAngleDeg };
  }
  return { label: "Bear Slightly Left", shortLabel: "SLIGHT L", signedAngleDeg };
}

export interface NearestShoreResult {
  waypoint: CoastlineWaypoint;
  haversine: HaversineBreakdown;
  bearingDeg: number;
}

export function findNearestCoastlinePoint(
  lat: number,
  lon: number,
  waypoints: CoastlineWaypoint[]
): NearestShoreResult {
  let bestWaypoint = waypoints[0];
  let bestHaversine = haversineDistance(lat, lon, bestWaypoint.lat, bestWaypoint.lon);

  for (let i = 1; i < waypoints.length; i++) {
    const wp = waypoints[i];
    const h = haversineDistance(lat, lon, wp.lat, wp.lon);
    if (h.distanceM < bestHaversine.distanceM) {
      bestWaypoint = wp;
      bestHaversine = h;
    }
  }

  return {
    waypoint: bestWaypoint,
    haversine: bestHaversine,
    bearingDeg: initialBearingDeg(lat, lon, bestWaypoint.lat, bestWaypoint.lon),
  };
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatCoord(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? "N" : "S") : value >= 0 ? "E" : "W";
  return `${Math.abs(value).toFixed(5)}° ${hemi}`;
}

export function formatRelativeAge(tsMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 3) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins < 60) return `${mins}m ${secs}s ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export function formatCompassCardinal(deg: number): string {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(normalizeAngle(deg) / 45) % 8;
  return dirs[idx];
}

export function formatLoraPacket(unit: FishermanUnit): string {
  const activeLat = unit.gpsValid ? unit.lat : unit.storedLat;
  const activeLon = unit.gpsValid ? unit.lon : unit.storedLon;
  const posFlag = unit.positionFlag === "CURRENT_FIX" ? "CUR" : unit.positionFlag === "STORED_LAST_KNOWN" ? "STR" : "NOFIX";
  return `${unit.id}|${activeLat.toFixed(5)},${activeLon.toFixed(5)}|${unit.alertType}|${posFlag}|${unit.batteryV.toFixed(2)}V`;
}
