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
}

type Subscriber = (snapshot: PiStateSnapshot) => void;

interface PiStoreContainer {
  state: PersistedState;
  subscribers: Set<Subscriber>;
  bootTimeMs: number;
  persistenceEnabled: boolean;
  driftTimerStarted: boolean;
}

const PERSIST_FILE = path.join(process.cwd(), ".shore-guide-pi-state.json");

function createFreshState(): PersistedState {
  const now = Date.now();
  return {
    units: createInitialFleet(now).map(unit => ({ ...unit, simulated: true })),
    alerts: [],
    totalPacketsRx: 4,
    lastPacketAt: now,
    lastSource: "Pi Demo Simulator",
    autoDriftEnabled: false,
    driftSpeed: 1,
  };
}

function loadStateFromDisk(): { state: PersistedState; persisted: boolean } {
  try {
    if (fs.existsSync(PERSIST_FILE)) {
      const raw = fs.readFileSync(PERSIST_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.units) && parsed.units.length > 0) {
        return {
          state: {
            units: parsed.units,
            alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
            totalPacketsRx:
              typeof parsed.totalPacketsRx === "number" ? parsed.totalPacketsRx : 0,
            lastPacketAt:
              typeof parsed.lastPacketAt === "number" ? parsed.lastPacketAt : Date.now(),
            lastSource:
              typeof parsed.lastSource === "string"
                ? parsed.lastSource
                : "Raspberry Pi Store",
            autoDriftEnabled:
              typeof parsed.autoDriftEnabled === "boolean"
                ? parsed.autoDriftEnabled
                : true,
            driftSpeed: parsed.driftSpeed === 2 ? 2 : 1,
          },
          persisted: true,
        };
      }
    }
  } catch {
    // Fallback to clean in-memory state if disk read fails
  }
  return { state: createFreshState(), persisted: true };
}

function saveStateToDisk(state: PersistedState): boolean {
  try {
    fs.writeFileSync(PERSIST_FILE + ".tmp", JSON.stringify(state, null, 2), "utf8");
    fs.renameSync(PERSIST_FILE + ".tmp", PERSIST_FILE);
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

export function getPiSnapshot(): PiStateSnapshot {
  const c = getContainer();
  return {
    units: c.state.units,
    alerts: c.state.alerts,
    serverTimeMs: Date.now(),
    controller: {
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
    },
  };
}

function emitSnapshot(persist = true) {
  const c = getContainer();
  if (persist) c.persistenceEnabled = saveStateToDisk(c.state);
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
  ts: number
) {
  const c = getContainer();
  if (c.state.alerts.some(a => a.deviceId === unit.id && a.alertType === alertType && a.status !== "RESCUED")) return;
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
    rssiDbm: unit.rssiDbm,
    status: "ACTIVE",
    source,
  };
  c.state.alerts = [event, ...c.state.alerts];
}

export function ingestTelemetryPacket(packet: IncomingTelemetryPacket): PiStateSnapshot {
  const c = getContainer();
  const ts = Date.now();
  const alertType = normalizeAlertType(packet.alert);
  const posFlag = normalizePositionFlag(packet.positionFlag, packet.gpsValid);
  const gpsValid = posFlag === "CURRENT_FIX";
  const sourceLabel = packet.source ?? "ESP32 Shore Serial";

  c.state.units = c.state.units.filter(u => !(u.simulated === true && u.id === packet.id));
  const idx = c.state.units.findIndex((u) => u.id === packet.id && u.simulated !== true);
  if (idx >= 0) {
    const existing = c.state.units[idx];
    const nextLat = packet.lat ?? existing.lat;
    const nextLon = packet.lon ?? existing.lon;
    const updated: FishermanUnit = {
      ...existing,
      fisherman: packet.fisherman ?? existing.fisherman,
      boatName: packet.boatName ?? existing.boatName,
      lat: gpsValid ? nextLat : existing.lat,
      lon: gpsValid ? nextLon : existing.lon,
      storedLat: gpsValid ? nextLat : existing.storedLat,
      storedLon: gpsValid ? nextLon : existing.storedLon,
      positionFlag: posFlag,
      gpsValid,
      lastFixTs: gpsValid ? ts : existing.lastFixTs,
      lastPacketTs: ts,
      headingDeg: packet.heading ?? existing.headingDeg,
      speedKnots: packet.speedKnots ?? existing.speedKnots,
      batteryV: packet.bat ?? existing.batteryV,
      batteryPct: packet.bat
        ? Math.max(0, Math.min(100, Math.round(((packet.bat - 3.3) / 0.9) * 100)))
        : existing.batteryPct,
      rssiDbm: packet.rssi ?? existing.rssiDbm,
      snrDb: packet.snr ?? existing.snrDb,
      alertType,
      accelG: packet.accelG ?? existing.accelG,
      immobileSeconds: packet.immobileSeconds ?? existing.immobileSeconds,
      trail: gpsValid
        ? [...existing.trail.slice(-19), { lat: nextLat, lon: nextLon, ts }]
        : existing.trail,
      sourceLabel,
      simulated: false,
    };
    c.state.units[idx] = updated;
    if (alertType !== "NONE") {
      recordAlert(updated, alertType, sourceLabel, ts);
    }
  } else {
    const lat = packet.lat ?? 8.435;
    const lon = packet.lon ?? 76.895;
    const batV = packet.bat ?? 3.9;
    const created: FishermanUnit = {
      id: packet.id,
      fisherman: packet.fisherman ?? `Wearable (${packet.id})`,
      boatName: packet.boatName ?? "Live LoRa Vessel",
      lat,
      lon,
      storedLat: lat,
      storedLon: lon,
      positionFlag: posFlag,
      gpsValid,
      lastFixTs: ts,
      lastPacketTs: ts,
      headingDeg: packet.heading ?? 45,
      speedKnots: packet.speedKnots ?? 1.2,
      batteryV: batV,
      batteryPct: Math.max(0, Math.min(100, Math.round(((batV - 3.3) / 0.9) * 100))),
      rssiDbm: packet.rssi ?? -82,
      snrDb: packet.snr ?? 5.5,
      alertType,
      accelG: packet.accelG ?? 1.0,
      immobileSeconds: packet.immobileSeconds ?? 0,
      trail: [{ lat, lon, ts }],
      sourceLabel,
    };
    c.state.units = [created, ...c.state.units];
    if (alertType !== "NONE") {
      recordAlert(created, alertType, sourceLabel, ts);
    }
  }

  c.state.totalPacketsRx += 1;
  c.state.lastPacketAt = ts;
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
  const c = getContainer();
  const ts = Date.now();

  if ("deviceId" in cmd && !c.state.units.some(u => u.id === cmd.deviceId && u.simulated === true)) throw new Error("Unknown simulation device");
  if (cmd.type === "SET_AUTO_DRIFT" && typeof cmd.enabled !== "boolean") throw new Error("Invalid enabled");
  if (cmd.type === "SET_DRIFT_SPEED" && cmd.speed !== 1 && cmd.speed !== 2) throw new Error("Invalid speed");
  if (cmd.type === "TRIGGER_ALERT" && !["SOS_MANUAL", "FALL_DETECTED", "IMMOBILITY"].includes(cmd.alertType)) throw new Error("Invalid alert");
  switch (cmd.type) {
    case "TRIGGER_ALERT": {
      c.state.units = c.state.units.map((u) => {
        if (u.id !== cmd.deviceId || u.simulated !== true) return u;
        const nextUnit: FishermanUnit = {
          ...u,
          alertType: cmd.alertType,
          lastPacketTs: ts,
          accelG: cmd.alertType === "FALL_DETECTED" ? 3.24 : u.accelG,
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
        u.id === cmd.deviceId && u.simulated === true ? { ...u, alertType: "NONE", accelG: 1.0 } : u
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
        if (u.id !== cmd.deviceId || u.simulated !== true) return u;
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
        if (u.id !== cmd.deviceId || u.simulated !== true) return u;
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
      c.state.units = [...c.state.units.filter(u => u.simulated !== true), ...createFreshState().units.filter(u => !c.state.units.some(live => live.simulated !== true && live.id === u.id))];
      c.state.alerts = c.state.alerts.filter(a => a.source !== "Live Demo Mode (Pi Backend)");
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

  if (target && status === "RESCUED" && !c.state.alerts.some(a => a.deviceId === target.deviceId && a.status !== "RESCUED")) {
    c.state.units = c.state.units.map((u) =>
      u.id === target.deviceId ? { ...u, alertType: "NONE", accelG: 1.0 } : u
    );
  }

  emitSnapshot();
  return getPiSnapshot();
}
