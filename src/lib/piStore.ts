import { cloudDemo } from "@/lib/cloudAccess";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInitialFleet } from "@/data/coastline";
import { normalizeAngle } from "@/lib/navigation";
import { normalizeAlertType, normalizePositionFlag } from "@/lib/packetParser";
import type {
  AlertEvent,
  AlertType,
  FishermanUnit,
  IncomingTelemetryPacket,
  PiStateSnapshot,
  RescueStatus,
} from "@/types/telemetry";

interface PersistedState {
  units: FishermanUnit[];
  alerts: AlertEvent[];
  totalPacketsRx: number;
  lastPacketAt: number | null;
  lastSource: string;
  autoDriftEnabled: boolean;
  driftSpeed: 1 | 2;
  recentPacketIds?: string[];
}

type Subscriber = (snapshot: PiStateSnapshot) => void;

interface PiStoreContainer {
  state: PersistedState;
  subscribers: Set<Subscriber>;
  bootTimeMs: number;
  persistenceEnabled: boolean;
  driftTimerStarted: boolean;
}

export const liveStation = !cloudDemo && process.env.SHORE_GUIDE_MODE === "live";
const PERSIST_FILE = process.env.SHORE_GUIDE_STATE_FILE || path.join(process.cwd(), liveStation ? ".shore-guide-live-state.json" : ".shore-guide-pi-state.json");

function createFreshState(): PersistedState {
  const now = Date.now();
  return {
    units: liveStation ? [] : createInitialFleet(now).map(u=>({...u,simulated:true})),
    alerts: [],
    totalPacketsRx: liveStation ? 0 : 4,
    lastPacketAt: liveStation ? null : now,
    lastSource: liveStation ? "Waiting for LoRa telemetry" : "Pi Demo Simulator",
    autoDriftEnabled: false,
    driftSpeed: 1,
  };
}

function loadStateFromDisk(): { state: PersistedState; persisted: boolean } {
  if (cloudDemo) return {state:createFreshState(),persisted:false};
  try {
    if (fs.existsSync(PERSIST_FILE)) {
      const raw = fs.readFileSync(PERSIST_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.units)) {
        return {
          state: {
            units: parsed.units,
            alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
            totalPacketsRx:
              typeof parsed.totalPacketsRx === "number" ? parsed.totalPacketsRx : 0,
            lastPacketAt:
              typeof parsed.lastPacketAt === "number" ? parsed.lastPacketAt : null,
            lastSource:
              typeof parsed.lastSource === "string"
                ? parsed.lastSource
                : "Raspberry Pi Store",
            autoDriftEnabled: !liveStation && (parsed.autoDriftEnabled ?? true),
            recentPacketIds: Array.isArray(parsed.recentPacketIds) ? parsed.recentPacketIds.slice(-1000) : [],
            driftSpeed: parsed.driftSpeed === 2 ? 2 : 1,
          },
          persisted: true,
        };
      }
      if (liveStation) throw new Error("Invalid state schema");
    }
  } catch {
    if (liveStation) throw new Error("Cannot read live station state; inspect state file before restarting");
  }
  return { state: createFreshState(), persisted: false };
}

function saveStateToDisk(state: PersistedState): boolean {
  try {
    fs.mkdirSync(path.dirname(PERSIST_FILE), { recursive: true });
    const temp = PERSIST_FILE + ".tmp";
    const fd = fs.openSync(temp, "w", 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(state), "utf8"); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(temp, PERSIST_FILE);
    return true;
  } catch {
    return false;
  }
}

const globalRef = globalThis as unknown as {
  __shoreGuidePiStore?: PiStoreContainer;
};

function getContainer(): PiStoreContainer {
  if (!globalRef.__shoreGuidePiStore) {
    const loaded = loadStateFromDisk();
    globalRef.__shoreGuidePiStore = {
      state: loaded.state,
      subscribers: new Set<Subscriber>(),
      bootTimeMs: Date.now(),
      persistenceEnabled: loaded.persisted,
      driftTimerStarted: false,
    };
  }
  return globalRef.__shoreGuidePiStore;
}

function freeDisk(): number | undefined { try {const stat=fs.statfsSync(path.dirname(PERSIST_FILE));return stat.bavail*stat.bsize;} catch {return undefined;} }
export function getPiSnapshot(): PiStateSnapshot {
  const c = getContainer();
  const now = Date.now();
  return {
    units: liveStation ? c.state.units.map(u => u.gpsValid && now-u.lastFixTs > 60000 ? {...u,gpsValid:false,positionFlag:"STORED_LAST_KNOWN" as const} : u) : c.state.units,
    alerts: liveStation ? c.state.alerts.map(a => a.positionFlag === "CURRENT_FIX" && now-(a.positionTs ?? a.timestamp)>60000 ? {...a,positionFlag:"STORED_LAST_KNOWN" as const} : a) : c.state.alerts,
    serverTimeMs: Date.now(),
    controller: {
      mode: liveStation ? "LIVE" : "DEMO",
      hostname: os.hostname(),
      platform: `${os.platform()} (${os.release()})`,
      arch: os.arch(),
      nodeVersion: process.version,
      uptimeSec: Math.floor((Date.now() - c.bootTimeMs) / 1000),
      totalPacketsRx: c.state.totalPacketsRx,
      sseSubscribers: c.subscribers.size,
      lastPacketAt: c.state.lastPacketAt,
      lastSource: c.state.lastSource,
      autoDriftEnabled: c.state.autoDriftEnabled,
      driftSpeed: c.state.driftSpeed,
      persistenceEnabled: c.persistenceEnabled,
      diskFreeBytes: liveStation ? freeDisk() : undefined,
    },
  };
}

function emitSnapshot(persist = true) {
  const c = getContainer();
  if (persist) c.persistenceEnabled = !cloudDemo && saveStateToDisk(c.state);
  const snap = getPiSnapshot();
  for (const listener of c.subscribers) {
    try {
      listener(snap);
    } catch {
      c.subscribers.delete(listener);
    }
  }
}

export function ensurePiDriftLoop() {
  if (liveStation) return;
  const c = getContainer();
  if (c.driftTimerStarted) return;
  c.driftTimerStarted = true;

  let tickCount = 0;
  setInterval(() => {
    tickCount += 1;
    if (!c.state.autoDriftEnabled) return;
    if (c.state.driftSpeed === 1 && tickCount % 2 !== 0) return;

    stepSimulationDriftInternal();
    emitSnapshot(false);
  }, 1500);
}

function stepSimulationDriftInternal() {
  const c = getContainer();
  const ts = Date.now();
  c.state.units = c.state.units.map((unit, idx) => {
    if (unit.simulated !== true) return unit;
    const headingDelta = ((idx % 2 === 0 ? 1 : -1) * 3.5) % 360;
    const nextHeading = normalizeAngle(unit.headingDeg + headingDelta);
    const rad = (nextHeading * Math.PI) / 180;
    const stepDeg = 0.00022 * (unit.speedKnots > 0.5 ? 1 : 0.35);

    const driftedLat = Math.max(
      8.36,
      Math.min(8.51, unit.lat + Math.cos(rad) * stepDeg)
    );
    const driftedLon = Math.max(
      76.845,
      Math.min(76.955, unit.lon + Math.sin(rad) * stepDeg)
    );

    const rssiJitter = ((Math.floor(ts / 1000) + idx) % 3) - 1;
    const nextRssi = Math.max(-105, Math.min(-62, unit.rssiDbm + rssiJitter));

    if (!unit.gpsValid) {
      return {
        ...unit,
        headingDeg: nextHeading,
        lastPacketTs: ts,
        rssiDbm: nextRssi,
        immobileSeconds: unit.immobileSeconds + 2,
      };
    }

    return {
      ...unit,
      lat: driftedLat,
      lon: driftedLon,
      storedLat: driftedLat,
      storedLon: driftedLon,
      lastFixTs: ts,
      lastPacketTs: ts,
      headingDeg: nextHeading,
      rssiDbm: nextRssi,
      trail: [...unit.trail.slice(-19), { lat: driftedLat, lon: driftedLon, ts }],
    };
  });
}

export function subscribePiEvents(listener: Subscriber): () => void {
  const c = getContainer();
  ensurePiDriftLoop();
  c.subscribers.add(listener);
  return () => {
    c.subscribers.delete(listener);
  };
}

function recordAlert(
  unit: FishermanUnit,
  alertType: Exclude<AlertType, "NONE">,
  source: string,
  ts: number,
  eventId?: string
) {
  const c = getContainer();
  const event: AlertEvent = {
    id: `${unit.id}-${alertType}-${ts}`,
    deviceId: unit.id,
    fisherman: unit.fisherman,
    boatName: unit.boatName,
    alertType,
    lat: unit.gpsValid ? unit.lat : unit.storedLat,
    lon: unit.gpsValid ? unit.lon : unit.storedLon,
    positionFlag: unit.positionFlag,
    timestamp: ts,
    positionTs: unit.lastFixTs || undefined,
    eventId,
    rssiDbm: unit.rssiDbm,
    status: "ACTIVE",
    source,
  };
  const all = [event, ...c.state.alerts];
  c.state.alerts = liveStation ? all.filter(a=>a.status!=="RESCUED").concat(all.filter(a=>a.status==="RESCUED").slice(0,500)) : all.slice(0,80);
}

export function ingestTelemetryPacket(packet: IncomingTelemetryPacket, receipt?: { id: string; ts: number }): PiStateSnapshot {
  const c = getContainer();
  if (receipt && c.state.recentPacketIds?.includes(receipt.id)) {
    if (!c.persistenceEnabled) emitSnapshot();
    return getPiSnapshot();
  }
  const ts = receipt?.ts ?? Date.now();
  const alertType = normalizeAlertType(packet.alert);
  const reportedFlag = normalizePositionFlag(packet.positionFlag, packet.gpsValid);
  const hasCoords = typeof packet.lat === "number" && Number.isFinite(packet.lat) && Math.abs(packet.lat) <= 90 && typeof packet.lon === "number" && Number.isFinite(packet.lon) && Math.abs(packet.lon) <= 180;
  const sampleTs = Math.max(0, ts - (packet.fixAgeMs ?? 0));
  const posFlag = liveStation && reportedFlag === "CURRENT_FIX" ? (!hasCoords || packet.gpsValid === false ? "NO_FIX" : ts - sampleTs > 15000 ? "STORED_LAST_KNOWN" : "CURRENT_FIX") : reportedFlag;
  const gpsValid = posFlag === "CURRENT_FIX";
  const sourceLabel = packet.source ?? "ESP32 Shore Serial";

  const idx = c.state.units.findIndex((u) => u.id === packet.id);
  if (liveStation && idx >= 0 && ts < c.state.units[idx].lastPacketTs) {
    // Preserve late distress reports without replacing the newest vessel readings.
    if (alertType !== "NONE" && !c.state.alerts.some(a=>a.deviceId===packet.id && a.alertType===alertType && (a.status!=="RESCUED" || (!!packet.eventId && a.eventId===packet.eventId)))) recordAlert(c.state.units[idx],alertType,sourceLabel,ts,packet.eventId);
    if (receipt) c.state.recentPacketIds=[...(c.state.recentPacketIds??[]).slice(-999),receipt.id];
    c.state.totalPacketsRx++; emitSnapshot(); return getPiSnapshot();
  }
  if (idx >= 0) {
    const existing = c.state.units[idx];
    const nextLat = packet.lat ?? existing.lat;
    const nextLon = packet.lon ?? existing.lon;
    const newerFix = !liveStation || sampleTs >= existing.lastFixTs;
    const useCurrentFix = gpsValid && newerFix;
    const useStoredFix = posFlag === "STORED_LAST_KNOWN" && hasCoords && newerFix && (!liveStation || packet.fixAgeMs !== undefined || existing.lastFixTs === 0);
    const effectiveFlag = liveStation && (!hasCoords || posFlag === "NO_FIX") && (existing.lastFixTs > 0 || existing.positionFlag === "STORED_LAST_KNOWN") ? "STORED_LAST_KNOWN" : liveStation && !hasCoords ? "NO_FIX" : !newerFix && hasCoords ? existing.positionFlag : posFlag;
    const updated: FishermanUnit = {
      ...existing,
      simulated: !liveStation,
      fisherman: packet.fisherman ?? existing.fisherman,
      boatName: packet.boatName ?? existing.boatName,
      lat: useCurrentFix ? nextLat : existing.lat,
      lon: useCurrentFix ? nextLon : existing.lon,
      storedLat: useCurrentFix || useStoredFix ? nextLat : existing.storedLat,
      storedLon: useCurrentFix || useStoredFix ? nextLon : existing.storedLon,
      positionFlag: effectiveFlag,
      gpsValid: effectiveFlag === "CURRENT_FIX",
      lastFixTs: useCurrentFix || (useStoredFix && packet.fixAgeMs !== undefined) ? sampleTs : existing.lastFixTs,
      lastPacketTs: ts,
      headingDeg: packet.heading ?? existing.headingDeg,
      speedKnots: packet.speedKnots ?? existing.speedKnots,
      batteryReported: liveStation ? packet.bat !== undefined : undefined,
      batteryV: packet.bat ?? existing.batteryV,
      batteryPct: packet.bat
        ? Math.max(0, Math.min(100, Math.round(((packet.bat - 3.3) / 0.9) * 100)))
        : existing.batteryPct,
      rssiDbm: packet.rssi ?? existing.rssiDbm,
      snrDb: packet.snr ?? existing.snrDb,
      alertType,
      waterIngress: packet.waterIngress,
      abnormalTilt: packet.abnormalTilt,
      mainPowerFailure: packet.mainPowerFailure,
      severeImpact: packet.severeImpact,
      safetySampleTs: ts,
      accelG: packet.accelG ?? existing.accelG,
      immobileSeconds: packet.immobileSeconds ?? existing.immobileSeconds,
      satellites: packet.satellites,
      hdop: packet.hdop,
      courseReported: packet.heading !== undefined && useCurrentFix,
      speedReported: packet.speedKnots !== undefined && useCurrentFix,
      trail: useCurrentFix && sampleTs > existing.lastFixTs
        ? [...existing.trail.slice(liveStation ? -359 : -19), { lat: nextLat, lon: nextLon, ts: sampleTs }]
        : existing.trail,
      sourceLabel,
    };
    c.state.units[idx] = updated;
    if (alertType !== "NONE" && (!liveStation || !c.state.alerts.some(a => a.deviceId === packet.id && a.alertType === alertType && (a.status !== "RESCUED" || (!!packet.eventId && a.eventId === packet.eventId))))) {
      recordAlert(updated, alertType, sourceLabel, ts, packet.eventId);
    }
  } else {
    const lat = packet.lat ?? (liveStation ? 0 : 8.435);
    const lon = packet.lon ?? (liveStation ? 0 : 76.895);
    const batV = packet.bat ?? (liveStation ? 0 : 3.9);
    const created: FishermanUnit = {
      id: packet.id,
      simulated: !liveStation,
      fisherman: packet.fisherman ?? `Boat device (${packet.id})`,
      boatName: packet.boatName ?? "Live LoRa Vessel",
      lat,
      lon,
      storedLat: lat,
      storedLon: lon,
      positionFlag: liveStation && !hasCoords ? "NO_FIX" : posFlag,
      gpsValid,
      lastFixTs: liveStation ? (gpsValid || (posFlag === "STORED_LAST_KNOWN" && hasCoords && packet.fixAgeMs !== undefined) ? sampleTs : 0) : ts,
      lastPacketTs: ts,
      headingDeg: packet.heading ?? (liveStation ? 0 : 45),
      speedKnots: packet.speedKnots ?? (liveStation ? 0 : 1.2),
      batteryReported: liveStation ? packet.bat !== undefined : undefined,
      batteryV: batV,
      batteryPct: Math.max(0, Math.min(100, Math.round(((batV - 3.3) / 0.9) * 100))),
      rssiDbm: packet.rssi ?? (liveStation ? 0 : -82),
      snrDb: packet.snr ?? (liveStation ? 0 : 5.5),
      alertType,
      waterIngress: packet.waterIngress,
      abnormalTilt: packet.abnormalTilt,
      mainPowerFailure: packet.mainPowerFailure,
      severeImpact: packet.severeImpact,
      safetySampleTs: ts,
      accelG: packet.accelG ?? 1.0,
      immobileSeconds: packet.immobileSeconds ?? 0,
      satellites: packet.satellites,
      hdop: packet.hdop,
      courseReported: gpsValid && packet.heading !== undefined,
      speedReported: gpsValid && packet.speedKnots !== undefined,
      trail: gpsValid ? [{ lat, lon, ts: sampleTs }] : [],
      sourceLabel,
    };
    c.state.units = [created, ...c.state.units];
    if (alertType !== "NONE" && (!liveStation || !c.state.alerts.some(a => a.deviceId === packet.id && a.alertType === alertType && (a.status !== "RESCUED" || (!!packet.eventId && a.eventId === packet.eventId))))) {
      recordAlert(created, alertType, sourceLabel, ts, packet.eventId);
    }
  }

  if (liveStation) {
    const unit = c.state.units.find(u=>u.id===packet.id)!;
    c.state.alerts = c.state.alerts.map(a => a.deviceId===unit.id && a.status!=="RESCUED" && unit.positionFlag!=="NO_FIX" && unit.lastFixTs >= (a.positionTs ?? 0) ? {...a,lat:unit.gpsValid?unit.lat:unit.storedLat,lon:unit.gpsValid?unit.lon:unit.storedLon,positionFlag:unit.positionFlag,positionTs:unit.lastFixTs,rssiDbm:unit.rssiDbm} : a);
    const open = c.state.alerts.find(a=>a.deviceId===unit.id && a.status!=="RESCUED");
    unit.alertType = open?.alertType ?? "NONE";
  }
  if (receipt) c.state.recentPacketIds = [...(c.state.recentPacketIds ?? []).slice(-999), receipt.id];
  c.state.totalPacketsRx += 1;
  c.state.lastPacketAt = Math.max(c.state.lastPacketAt ?? 0,ts);
  c.state.lastSource = sourceLabel;
  emitSnapshot();
  return getPiSnapshot();
}

export type SimulationCommand =
  | { type: "TRIGGER_ALERT"; deviceId: string; alertType: Exclude<AlertType, "NONE"> }
  | { type: "CLEAR_DEVICE_ALERT"; deviceId: string }
  | { type: "TOGGLE_GPS_LOSS"; deviceId: string }
  | { type: "STEP_GPS_DRIFT"; deviceId: string }
  | { type: "SET_AUTO_DRIFT"; enabled: boolean }
  | { type: "SET_DRIFT_SPEED"; speed: 1 | 2 }
  | { type: "RESET_FLEET" };

export function runSimulationCommand(cmd: SimulationCommand): PiStateSnapshot {
  if (liveStation) throw new Error("Simulation disabled in live mode");
  const c = getContainer();
  const ts = Date.now();
  if ("deviceId" in cmd && !c.state.units.some(u=>u.id===cmd.deviceId && u.simulated===true)) throw new Error("Unknown simulation device");
  if (cmd.type==="SET_AUTO_DRIFT" && typeof cmd.enabled!=="boolean") throw new Error("Invalid enabled");
  if (cmd.type==="SET_DRIFT_SPEED" && cmd.speed!==1 && cmd.speed!==2) throw new Error("Invalid speed");
  if (cmd.type==="TRIGGER_ALERT" && !["SOS_MANUAL","BOAT_DAMAGE_SUSPECTED","IMMOBILITY"].includes(cmd.alertType)) throw new Error("Invalid alert");

  switch (cmd.type) {
    case "TRIGGER_ALERT": {
      c.state.units = c.state.units.map((u) => {
        if (u.id !== cmd.deviceId || u.simulated!==true) return u;
        const nextUnit: FishermanUnit = {
          ...u,
          alertType: cmd.alertType,
          lastPacketTs: ts,
          accelG: cmd.alertType === "BOAT_DAMAGE_SUSPECTED" ? 3.24 : u.accelG,
          immobileSeconds: cmd.alertType === "IMMOBILITY" ? 120 : u.immobileSeconds,
        };
        recordAlert(nextUnit, cmd.alertType, "Live Demo Mode (Pi Backend)", ts);
        return nextUnit;
      });
      c.state.totalPacketsRx += 1;
      c.state.lastPacketAt = ts;
      c.state.lastSource = "Live Demo Mode";
      break;
    }
    case "CLEAR_DEVICE_ALERT": {
      c.state.units = c.state.units.map((u) =>
        u.id === cmd.deviceId && u.simulated===true ? { ...u, alertType: "NONE", accelG: 1.0 } : u
      );
      c.state.alerts = c.state.alerts.map((a) =>
        a.deviceId === cmd.deviceId && a.source === "Live Demo Mode (Pi Backend)" && a.status !== "RESCUED"
          ? { ...a, status: "RESCUED", acknowledgedAt: a.acknowledgedAt ?? ts }
          : a
      );
      break;
    }
    case "TOGGLE_GPS_LOSS": {
      c.state.units = c.state.units.map((u) => {
        if (u.id !== cmd.deviceId || u.simulated!==true) return u;
        const nextValid = !u.gpsValid;
        return {
          ...u,
          gpsValid: nextValid,
          positionFlag: nextValid ? "CURRENT_FIX" : "STORED_LAST_KNOWN",
          lastFixTs: nextValid ? ts : u.lastFixTs,
          lastPacketTs: ts,
        };
      });
      break;
    }
    case "STEP_GPS_DRIFT": {
      c.state.units = c.state.units.map((u) => {
        if (u.id !== cmd.deviceId || u.simulated!==true) return u;
        const nextLat = Number((u.lat - 0.0022).toFixed(5));
        const nextLon = Number((u.lon - 0.0028).toFixed(5));
        return {
          ...u,
          lat: nextLat,
          lon: nextLon,
          storedLat: nextLat,
          storedLon: nextLon,
          gpsValid: true,
          positionFlag: "CURRENT_FIX",
          lastFixTs: ts,
          lastPacketTs: ts,
          trail: [...u.trail.slice(-19), { lat: nextLat, lon: nextLon, ts }],
        };
      });
      c.state.totalPacketsRx += 1;
      c.state.lastPacketAt = ts;
      break;
    }
    case "SET_AUTO_DRIFT": {
      c.state.autoDriftEnabled = cmd.enabled;
      break;
    }
    case "SET_DRIFT_SPEED": {
      c.state.driftSpeed = cmd.speed;
      break;
    }
    case "RESET_FLEET": {
      c.state = createFreshState();
      break;
    }
  }

  emitSnapshot();
  return getPiSnapshot();
}

export function updateAlertStatusOnPi(
  alertId: string,
  status: RescueStatus,
  operatorNote?: string
): PiStateSnapshot {
  const c = getContainer();
  const ts = Date.now();
  const target = c.state.alerts.find((a) => a.id === alertId);
  if (!target) throw new Error("Unknown alert ID");

  c.state.alerts = c.state.alerts.map((a) => {
    if (a.id !== alertId) return a;
    return {
      ...a,
      status,
      acknowledgedAt:
        status === "ACKNOWLEDGED" || status === "RESCUED"
          ? a.acknowledgedAt ?? ts
          : a.acknowledgedAt,
      operatorNote: operatorNote ?? a.operatorNote,
    };
  });

  if (target && status === "RESCUED") {
    c.state.units = c.state.units.map((u) =>
      u.id === target.deviceId ? { ...u, alertType: c.state.alerts.find(a=>a.deviceId===u.id && a.status!=="RESCUED")?.alertType ?? "NONE" } : u
    );
  }

  emitSnapshot();
  return getPiSnapshot();
}
