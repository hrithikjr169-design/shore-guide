import type {
  AlertType,
  IncomingTelemetryPacket,
  PositionFlag,
} from "@/types/telemetry";

export function normalizeAlertType(raw?: string): AlertType {
  if (!raw) return "NONE";
  const upper = raw.trim().toUpperCase();
  if (upper === "SOS" || upper === "SOS_MANUAL" || upper === "MANUAL_SOS") {
    return "SOS_MANUAL";
  }
  if (upper === "FALL" || upper === "FALL_DETECTED" || upper === "BOAT_DAMAGE_SUSPECTED") {
    return "BOAT_DAMAGE_SUSPECTED";
  }
  if (upper === "IMMOBILE" || upper === "IMMOBILITY") {
    return "IMMOBILITY";
  }
  return "NONE";
}

export function normalizePositionFlag(
  rawFlag?: string,
  gpsValid?: boolean
): PositionFlag {
  if (rawFlag) {
    const upper = rawFlag.trim().toUpperCase();
    if (upper === "CUR" || upper === "CURRENT" || upper === "CURRENT_FIX") {
      return "CURRENT_FIX";
    }
    if (upper === "STR" || upper === "STORED" || upper === "STORED_LAST_KNOWN") {
      return "STORED_LAST_KNOWN";
    }
    if (upper === "NOFIX" || upper === "NO_FIX") {
      return "NO_FIX";
    }
  }
  if (gpsValid === true) return "CURRENT_FIX";
  if (gpsValid === false) return "STORED_LAST_KNOWN";
  return "NO_FIX";
}

/**
 * Parses either JSON lines or compact CSV/pipe packets from an ESP32 Shore Receiver:
 * JSON: {"id":"SG-NODE-01","lat":8.4465,"lon":76.8985,"alert":"SOS","gpsValid":true,"heading":42,"bat":3.92,"rssi":-76}
 * Pipe/CSV: SG-NODE-01,8.4465,76.8985,SOS,CUR,42,3.92,-76
 */
export function parseIncomingLine(
  rawLine: string,
  defaultSource = "Serial / Bridge"
): IncomingTelemetryPacket | null {
  const line = rawLine.trim();
  if (!line) return null;

  if (line.startsWith("{")) {
    try {
      const parsed = JSON.parse(line) as Record<string, unknown>;
      const rawId = parsed.id ?? parsed.deviceId;
      const id = typeof rawId === "string" ? rawId.trim() : "";
      if (!id || (parsed.fixAgeMs !== undefined && (typeof parsed.fixAgeMs !== "number" || !Number.isSafeInteger(parsed.fixAgeMs) || parsed.fixAgeMs < 0))) return null;

      const coordinate = (v: unknown, max: number) => {
        if (typeof v !== "number" && (typeof v !== "string" || !v.trim())) return undefined;
        const n=Number(v); return Number.isFinite(n) && Math.abs(n)<=max ? n : undefined;
      };
      const lat=coordinate(parsed.lat,90),lon=coordinate(parsed.lon,180);
      if ((parsed.lat!==undefined && lat===undefined) || (parsed.lon!==undefined && lon===undefined)) return null;
      const flag=normalizePositionFlag(String(parsed.positionFlag??parsed.posFlag??""),typeof parsed.gpsValid==="boolean"?parsed.gpsValid:undefined);
      const positionFlag=lat===undefined||lon===undefined||(flag==="CURRENT_FIX"&&parsed.gpsValid===false)?"NO_FIX":flag;
      return {
        id,
        fisherman: parsed.fisherman ? String(parsed.fisherman) : undefined,
        boatName: parsed.boatName ? String(parsed.boatName) : undefined,
        lat, lon,
        gpsValid: positionFlag==="CURRENT_FIX", positionFlag,
        alert: normalizeAlertType(
          parsed.alert ? String(parsed.alert) : parsed.alertType ? String(parsed.alertType) : undefined
        ),
        heading: typeof parsed.heading === "number" ? parsed.heading : undefined,
        speedKnots: typeof parsed.speedKnots === "number" ? parsed.speedKnots : undefined,
        bat: typeof parsed.bat === "number" ? parsed.bat : undefined,
        rssi: typeof parsed.rssi === "number" ? parsed.rssi : undefined,
        snr: typeof parsed.snr === "number" ? parsed.snr : undefined,
        accelG: typeof parsed.accelG === "number" ? parsed.accelG : undefined,
        immobileSeconds:
          typeof parsed.immobileSeconds === "number" ? parsed.immobileSeconds : undefined,
        waterIngress: typeof parsed.waterIngress === "boolean" ? parsed.waterIngress : typeof parsed.w === "boolean" ? parsed.w : undefined,
        abnormalTilt: typeof parsed.abnormalTilt === "boolean" ? parsed.abnormalTilt : typeof parsed.t === "boolean" ? parsed.t : undefined,
        mainPowerFailure: typeof parsed.mainPowerFailure === "boolean" ? parsed.mainPowerFailure : typeof parsed.p === "boolean" ? parsed.p : undefined,
        severeImpact: typeof parsed.severeImpact === "boolean" ? parsed.severeImpact : typeof parsed.i === "boolean" ? parsed.i : undefined,
        eventId: typeof parsed.eventId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(parsed.eventId) ? parsed.eventId : undefined,
        fixAgeMs: typeof parsed.fixAgeMs === "number" && Number.isSafeInteger(parsed.fixAgeMs) && parsed.fixAgeMs >= 0 ? parsed.fixAgeMs : undefined,
        satellites: typeof parsed.satellites === "number" && Number.isInteger(parsed.satellites) && parsed.satellites >= 0 && parsed.satellites <= 255 ? parsed.satellites : undefined,
        hdop: typeof parsed.hdop === "number" && Number.isFinite(parsed.hdop) && parsed.hdop >= 0 ? parsed.hdop : undefined,
        source: defaultSource,
      };
    } catch {
      return null;
    }
  }

  // Pipe or comma separated format: ID|LAT,LON|ALERT|POS|BAT  or  ID,LAT,LON,ALERT,POS,HEADING,BAT,RSSI
  const parts = line.includes("|")
    ? line.replace("|", ",").split(/[|,]/)
    : line.split(",");

  if (parts.length < 3) return null;
  const id = parts[0]?.trim();
  const lat = Number(parts[1]);
  const lon = Number(parts[2]);
  if (!id || !parts[1]?.trim() || !parts[2]?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) return null;

  const alert = normalizeAlertType(parts[3]);
  const posFlag = normalizePositionFlag(parts[4]);
  if (line.includes("|") && parts.length===6) {
    const bat=Number(parts[5].replace(/V$/i,"")); return {id,lat,lon,alert,positionFlag:posFlag,gpsValid:posFlag==="CURRENT_FIX",bat:Number.isFinite(bat)?bat:undefined,source:defaultSource};
  }
  const heading = parts[5] !== undefined && !Number.isNaN(Number(parts[5])) ? Number(parts[5]) : undefined;
  const bat = parts[6] !== undefined && !Number.isNaN(Number(parts[6].replace("V", "")))
    ? Number(parts[6].replace("V", ""))
    : undefined;
  const rssi = parts[7] !== undefined && !Number.isNaN(Number(parts[7])) ? Number(parts[7]) : undefined;

  return {
    id,
    lat,
    lon,
    gpsValid: posFlag === "CURRENT_FIX",
    positionFlag: posFlag,
    alert,
    heading,
    bat,
    rssi,
    source: defaultSource,
  };
}
