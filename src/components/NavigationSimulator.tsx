"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUp,
  Bell,
  Compass,
  Cpu,
  Navigation,
  Radio,
  Satellite,
  Siren,
} from "lucide-react";
import { SHORE_WAYPOINTS } from "@/data/coastline";
import {
  calibratedHeadingDeg,
  EARTH_RADIUS_M,
  findNearestCoastlinePoint,
  formatCompassCardinal,
  formatDistance,
  getTurnGuidance,
  haversineDistance,
  initialBearingDeg,
  relativeTurnAngleDeg,
} from "@/lib/navigation";
import type { AlertType, FishermanUnit } from "@/types/telemetry";

interface NavigationSimulatorProps {
  units: FishermanUnit[];
  selectedUnitId: string;
}

type GpsSimState = "VALID" | "STORED_FALLBACK" | "NO_FIX_COLD";
type MotionProfile = "NORMAL" | "DAMAGE_SCENARIO" | "IMMOBILITY" | "MANUAL_SOS";

export function NavigationSimulator({
  units,
  selectedUnitId,
}: NavigationSimulatorProps) {
  const initialUnit =
    units.find((u) => u.id === selectedUnitId) ?? units[0];

  const [lat, setLat] = useState(initialUnit?.lat ?? 8.4465);
  const [lon, setLon] = useState(initialUnit?.lon ?? 76.8985);
  const [targetId, setTargetId] = useState<string>("AUTO_NEAREST");
  const [rawHeading, setRawHeading] = useState(initialUnit?.headingDeg ?? 42);
  const [calibrationOffset, setCalibrationOffset] = useState(2);
  const [magneticDeclination, setMagneticDeclination] = useState(-2.1);
  const [gpsState, setGpsState] = useState<GpsSimState>("VALID");
  const [fixAgeSeconds, setFixAgeSeconds] = useState(64);
  const [motionProfile, setMotionProfile] = useState<MotionProfile>("NORMAL");

  const syncFromFleetUnit = (unitId: string) => {
    const u = units.find((item) => item.id === unitId);
    if (!u) return;
    setLat(u.gpsValid ? u.lat : u.storedLat);
    setLon(u.gpsValid ? u.lon : u.storedLon);
    setRawHeading(Math.round(u.headingDeg));
    setGpsState(u.gpsValid ? "VALID" : "STORED_FALLBACK");
  };

  const navResult = useMemo(() => {
    if (targetId === "AUTO_NEAREST") {
      return findNearestCoastlinePoint(lat, lon, SHORE_WAYPOINTS);
    }
    const wp =
      SHORE_WAYPOINTS.find((w) => w.id === targetId) ?? SHORE_WAYPOINTS[0];
    return {
      waypoint: wp,
      haversine: haversineDistance(lat, lon, wp.lat, wp.lon),
      bearingDeg: initialBearingDeg(lat, lon, wp.lat, wp.lon),
    };
  }, [lat, lon, targetId]);

  const calibratedH = calibratedHeadingDeg(
    rawHeading,
    calibrationOffset,
    magneticDeclination
  );
  const deltaTurn = relativeTurnAngleDeg(navResult.bearingDeg, calibratedH);
  const guidance = getTurnGuidance(deltaTurn);

  const activeAlert: AlertType =
    motionProfile === "MANUAL_SOS"
      ? "SOS_MANUAL"
      : motionProfile === "DAMAGE_SCENARIO"
        ? "BOAT_DAMAGE_SUSPECTED"
        : motionProfile === "IMMOBILITY"
          ? "IMMOBILITY"
          : "NONE";

  const simulatedAccelG =
    motionProfile === "DAMAGE_SCENARIO"
      ? 3.18
      : motionProfile === "IMMOBILITY"
        ? 0.99
        : motionProfile === "MANUAL_SOS"
          ? 1.12
          : 1.04;

  const posFlag =
    gpsState === "VALID"
      ? "CUR"
      : gpsState === "STORED_FALLBACK"
        ? "STR"
        : "NOFIX";

  const simulatedLoraPacket = `SG-NODE-01|${
    gpsState === "NO_FIX_COLD" ? "0.00000,0.00000" : `${lat.toFixed(5)},${lon.toFixed(5)}`
  }|${activeAlert}|${posFlag}|3.92V`;

  return (
    <div className="space-y-6">
      {/* Header + Sync Bar */}
      <div className="nest-card-border">
        <div className="nest-card-surface p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="nest-eyebrow">
              {"{ BOAT-MOUNTED GUIDANCE & OLED SIMULATOR }"}
              <span className="nest-cursor">_</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-medium text-white tracking-tight">
              Direction-to-Land &amp; Alert Simulator
            </h2>
            <p className="nest-mono text-xs text-white/65 max-w-2xl">
              ESP32 firmware math: Haversine shore distance, QMC5883L compass heading with calibration &amp; magnetic declination, turn angle δ, and MPU6050 / GPIO32 states.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="nest-mono text-xs text-white/60">Sync live node:</span>
            {units.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => syncFromFleetUnit(u.id)}
                className="nest-btn nest-btn-dark px-3 py-1.5 text-xs nest-mono"
              >
                {u.id}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main 3-Column Simulator */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Sensor Inputs */}
        <div className="lg:col-span-5 nest-card-border">
          <div className="nest-card-surface p-6 space-y-5 h-full">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#ea2845]" />
              Boat Sensor Inputs
            </h3>

            {/* GPS Fix State */}
            <div className="space-y-2">
              <label className="nest-mono text-[11px] uppercase text-white/65 flex items-center gap-1.5">
                <Satellite className="w-3.5 h-3.5 text-[#ea2845]" />
                NEO-6M GPS State (UART2 RX2=GPIO16, TX2=GPIO17)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "VALID", label: "Valid Fix" },
                    { id: "STORED_FALLBACK", label: "Lost (Stored)" },
                    { id: "NO_FIX_COLD", label: "No GPS Fix" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGpsState(opt.id)}
                    className={`nest-btn py-2 px-2 text-xs ${
                      gpsState === opt.id ? "nest-btn-light" : "nest-btn-dark"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {gpsState === "STORED_FALLBACK" && (
                <div className="pt-1">
                  <div className="flex justify-between text-[11px] text-[#fbbf24] mb-1">
                    <span>Last-Known Stored Coordinate Age</span>
                    <span className="nest-mono">{fixAgeSeconds}s old</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={600}
                    value={fixAgeSeconds}
                    onChange={(e) => setFixAgeSeconds(Number(e.target.value))}
                    className="w-full accent-[#f59e0b]"
                  />
                </div>
              )}
            </div>

            {/* Lat / Lon Sliders */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-white/65">Latitude (°N)</span>
                  <span className="nest-mono text-white">{lat.toFixed(4)}°</span>
                </div>
                <input
                  type="range"
                  min={8.35}
                  max={8.52}
                  step={0.0005}
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                  disabled={gpsState === "NO_FIX_COLD"}
                  className="w-full accent-[#ea2845] disabled:opacity-40"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-white/65">Longitude (°E)</span>
                  <span className="nest-mono text-white">{lon.toFixed(4)}°</span>
                </div>
                <input
                  type="range"
                  min={76.84}
                  max={76.96}
                  step={0.0005}
                  value={lon}
                  onChange={(e) => setLon(Number(e.target.value))}
                  disabled={gpsState === "NO_FIX_COLD"}
                  className="w-full accent-[#ea2845] disabled:opacity-40"
                />
              </div>
            </div>

            {/* Coastline Destination */}
            <div>
              <label
                htmlFor="sim-coast-target"
                className="nest-mono text-[11px] uppercase text-white/65 block mb-1.5"
              >
                Stored Coastline / Preset Harbour Target
              </label>
              <select
                id="sim-coast-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full bg-[#141414] border border-white/15 rounded-2xl px-3.5 py-2.5 text-xs text-white"
              >
                <option value="AUTO_NEAREST">
                  Auto-Nearest Coastline Point (Haversine min)
                </option>
                {SHORE_WAYPOINTS.map((wp) => (
                  <option key={wp.id} value={wp.id}>
                    {wp.name} ({wp.lat.toFixed(3)}°N, {wp.lon.toFixed(3)}°E)
                  </option>
                ))}
              </select>
            </div>

            {/* Compass Heading + Calibration + Declination */}
            <div className="space-y-3 pt-3 border-t border-white/10">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-white/65">
                    QMC5883L Raw Heading (<code className="text-white">H_raw</code>)
                  </span>
                  <span className="nest-mono text-[#ea2845] font-semibold">
                    {rawHeading}° {formatCompassCardinal(rawHeading)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={rawHeading}
                  onChange={(e) => setRawHeading(Number(e.target.value))}
                  className="w-full accent-[#ea2845]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-white/60">Cal Offset</span>
                    <span className="nest-mono text-white">
                      {calibrationOffset >= 0 ? `+${calibrationOffset}` : calibrationOffset}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={0.5}
                    value={calibrationOffset}
                    onChange={(e) => setCalibrationOffset(Number(e.target.value))}
                    className="w-full accent-white"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-white/60">Declination D</span>
                    <span className="nest-mono text-white">
                      {magneticDeclination >= 0
                        ? `+${magneticDeclination}`
                        : magneticDeclination}
                      °
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.1}
                    value={magneticDeclination}
                    onChange={(e) => setMagneticDeclination(Number(e.target.value))}
                    className="w-full accent-white"
                  />
                </div>
              </div>
            </div>

            {/* MPU6050 & GPIO32 Alert Simulator */}
            <div className="space-y-2 pt-3 border-t border-white/10">
              <label className="nest-mono text-[11px] uppercase text-white/65 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#ea2845]" />
                MPU6050 Motion &amp; GPIO32 SOS Trigger
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMotionProfile("NORMAL")}
                  className={`nest-btn py-2 px-2.5 text-xs ${
                    motionProfile === "NORMAL" ? "nest-btn-light" : "nest-btn-dark"
                  }`}
                >
                  Normal Wave
                </button>
                <button
                  type="button"
                  onClick={() => setMotionProfile("MANUAL_SOS")}
                  className={`nest-btn py-2 px-2.5 text-xs ${
                    motionProfile === "MANUAL_SOS" ? "nest-btn-crimson" : "nest-btn-dark"
                  }`}
                >
                  <Siren className="w-3.5 h-3.5" />
                  SOS (GPIO32)
                </button>
                <button
                  type="button"
                  onClick={() => setMotionProfile("DAMAGE_SCENARIO")}
                  className={`nest-btn py-2 px-2.5 text-xs ${
                    motionProfile === "DAMAGE_SCENARIO" ? "nest-btn-crimson" : "nest-btn-dark"
                  }`}
                >
                  Damage / Capsize
                </button>
                <button
                  type="button"
                  onClick={() => setMotionProfile("IMMOBILITY")}
                  className={`nest-btn py-2 px-2.5 text-xs ${
                    motionProfile === "IMMOBILITY"
                      ? "bg-[#f59e0b] text-[#050303]"
                      : "nest-btn-dark"
                  }`}
                >
                  Immobility
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Center: 0.96" OLED Hardware Mockup + Compass Rose */}
        <div className="lg:col-span-4 space-y-6">
          {/* Framed OLED Window */}
          <div className="relative">
            <div className="nest-ambient-crimson" />
            <div className="nest-window-outer">
              <div className="nest-window-shell p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="nest-mono text-[11px] uppercase text-white/60">
                    0.96&quot; I2C OLED (SSD1306)
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={`nest-mono inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                        activeAlert !== "NONE"
                          ? "bg-[#ea2845] text-white animate-pulse"
                          : "bg-white/10 text-white/70"
                      }`}
                    >
                      <Bell className="w-3 h-3" />
                      GPIO26 {activeAlert !== "NONE" ? "BUZZ" : "IDLE"}
                    </span>
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                        activeAlert !== "NONE"
                          ? "bg-[#ea2845] animate-ping"
                          : "bg-[#22c55e]"
                      }`}
                      title="Status LED on GPIO25"
                    />
                  </div>
                </div>

                {/* Hardware OLED Display Bezel */}
                <div className="rounded-2xl bg-[#050303] border-2 border-white/15 p-3 shadow-inner">
                  <div className="rounded-lg bg-[#040d18] border border-[#1a3a5c] p-3.5 nest-mono text-[#7dd3fc] min-h-[188px] flex flex-col justify-between">
                    <div className="flex items-center justify-between text-[11px] border-b border-[#1a3a5c] pb-1.5">
                      <span className="text-[#fbbf24]">
                        {gpsState === "VALID"
                          ? "GPS:OK"
                          : gpsState === "STORED_FALLBACK"
                            ? `STR:${fixAgeSeconds}s`
                            : "NO GPS FIX"}
                      </span>
                      <span>H:{Math.round(calibratedH)}°</span>
                      <span
                        className={
                          activeAlert !== "NONE"
                            ? "bg-[#ea2845] text-white px-1.5 rounded font-bold"
                            : "text-[#7dd3fc]"
                        }
                      >
                        {activeAlert === "SOS_MANUAL"
                          ? "SOS TX!"
                          : activeAlert === "BOAT_DAMAGE_SUSPECTED"
                            ? "DAMAGE!"
                            : activeAlert === "IMMOBILITY"
                              ? "IMMOB!"
                              : "LoRa RDY"}
                      </span>
                    </div>

                    {gpsState === "NO_FIX_COLD" ? (
                      <div className="py-5 text-center space-y-1.5">
                        <div className="text-sm font-bold text-[#fbbf24] tracking-wide">
                          Waiting for GPS...
                        </div>
                        <div className="text-[11px] text-[#7dd3fc]/85">
                          No GPS fix stored yet
                        </div>
                        <div className="text-[10px] text-[#7dd3fc]/65">
                          Heading H = {Math.round(calibratedH)}° (Compass OK)
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 flex items-center justify-between gap-3">
                        <div className="flex flex-col items-center justify-center w-20 h-20 rounded-lg border border-[#1a436e] bg-[#07182e]">
                          <div
                            style={{ transform: `rotate(${deltaTurn}deg)` }}
                            className="transition-transform duration-200"
                          >
                            <ArrowUp className="w-11 h-11 text-[#7dd3fc] stroke-[2.5]" />
                          </div>
                          <span className="text-[10px] mt-0.5 text-[#fbbf24]">
                            δ {Math.round(deltaTurn)}°
                          </span>
                        </div>

                        <div className="flex-1 text-right space-y-1">
                          <div className="text-[11px] text-[#7dd3fc]/75 uppercase">
                            {navResult.waypoint.id}
                          </div>
                          <div className="text-xl font-bold text-white leading-none">
                            {formatDistance(navResult.haversine.distanceM)}
                          </div>
                          <div className="text-xs font-bold text-[#fbbf24]">
                            {guidance.shortLabel}
                          </div>
                          <div className="text-[10px] text-[#7dd3fc]/75">
                            θ={Math.round(navResult.bearingDeg)}°{" "}
                            {gpsState === "STORED_FALLBACK" ? "(LAST KNOWN)" : ""}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="text-[10px] border-t border-[#1a3a5c] pt-1 flex justify-between text-[#7dd3fc]/80">
                      <span>
                        {gpsState === "NO_FIX_COLD"
                          ? "Keep clear sky view"
                          : guidance.label}
                      </span>
                      <span>GPIO25/26</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Dual-Ring Compass Rose */}
          <div className="nest-card-border">
            <div className="nest-card-surface p-5 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-2">
                <span className="nest-mono text-[11px] uppercase text-white/60 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#ea2845]" />
                  Heading (H) vs. Bearing (θ)
                </span>
                <span className="nest-mono text-xs text-[#ea2845] font-semibold">
                  δ = {Math.round(deltaTurn)}°
                </span>
              </div>

              <svg viewBox="0 0 220 220" className="w-52 h-52">
                <circle
                  cx="110"
                  cy="110"
                  r="92"
                  fill="#0b0b0b"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <circle
                  cx="110"
                  cy="110"
                  r="66"
                  fill="none"
                  stroke="rgba(255,255,255,0.1)"
                  strokeDasharray="3 3"
                />
                {[
                  { label: "N", x: 110, y: 15 },
                  { label: "E", x: 207, y: 114 },
                  { label: "S", x: 110, y: 213 },
                  { label: "W", x: 13, y: 114 },
                ].map((c) => (
                  <text
                    key={c.label}
                    x={c.x}
                    y={c.y}
                    textAnchor="middle"
                    fill={c.label === "N" ? "#ea2845" : "rgba(255,255,255,0.55)"}
                    fontSize="11"
                    fontWeight="700"
                  >
                    {c.label}
                  </text>
                ))}

                <g transform={`rotate(${calibratedH} 110 110)`}>
                  <line
                    x1="110"
                    y1="110"
                    x2="110"
                    y2="46"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                  />
                  <polygon points="110,36 104,50 116,50" fill="#f59e0b" />
                </g>

                {gpsState !== "NO_FIX_COLD" && (
                  <g transform={`rotate(${navResult.bearingDeg} 110 110)`}>
                    <line
                      x1="110"
                      y1="110"
                      x2="110"
                      y2="30"
                      stroke="#ea2845"
                      strokeWidth="3"
                    />
                    <polygon points="110,20 103,36 117,36" fill="#ea2845" />
                  </g>
                )}

                <circle cx="110" cy="110" r="6" fill="#ffffff" />
              </svg>

              <div className="flex flex-wrap justify-center gap-4 text-[11px] mt-1">
                <span className="flex items-center gap-1.5 text-[#fbbf24]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" />
                  Heading H ({calibratedH.toFixed(1)}°)
                </span>
                <span className="flex items-center gap-1.5 text-[#f47a87]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ea2845]" />
                  Bearing θ ({navResult.bearingDeg.toFixed(1)}°)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Code-Style Math Breakdown (Section 09 Aesthetic) */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-[24px] border border-white/15 bg-[#181818] overflow-hidden">
            <div className="px-4 py-3 bg-[#1a1a1a] border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5 text-[#ea2845]" />
                Firmware Math
              </span>
              <span className="nest-mono text-[10px] text-white/45">nav.ino</span>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="rounded-xl bg-[#101010] border border-white/10 p-3 space-y-1 nest-mono">
                <div className="text-white/50 text-[10px] uppercase">
                  1. Haversine (R = {EARTH_RADIUS_M.toLocaleString()} m)
                </div>
                <div className="text-[#ffa657]">
                  Δφ = {navResult.haversine.deltaPhiRad.toFixed(5)} rad
                </div>
                <div className="text-[#ffa657]">
                  Δλ = {navResult.haversine.deltaLambdaRad.toFixed(5)} rad
                </div>
                <div className="text-[#a5d6ff]">
                  a = {navResult.haversine.a.toExponential(3)}
                </div>
                <div className="text-[#a5d6ff]">
                  c = {navResult.haversine.c.toFixed(6)} rad
                </div>
                <div className="text-[#4ade80] font-bold pt-1 border-t border-white/10">
                  d = {formatDistance(navResult.haversine.distanceM)}
                </div>
              </div>

              <div className="rounded-xl bg-[#101010] border border-white/10 p-3 space-y-1 nest-mono">
                <div className="text-white/50 text-[10px] uppercase">
                  2. Relative Turn δ
                </div>
                <div className="text-white/80">
                  H = ({rawHeading} + {calibrationOffset} + {magneticDeclination}) mod 360
                </div>
                <div className="text-[#fbbf24]">H = {calibratedH.toFixed(1)}°</div>
                <div className="text-[#ff7b72]">θ = {navResult.bearingDeg.toFixed(1)}°</div>
                <div className="text-[#4ade80] font-bold pt-1 border-t border-white/10">
                  δ = (θ − H + 360) mod 360 = {deltaTurn.toFixed(1)}°
                </div>
              </div>

              <div className="rounded-xl bg-[#101010] border border-white/10 p-3 space-y-1.5">
                <div className="nest-mono text-white/50 text-[10px] uppercase flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#ea2845]" />
                  3. Outgoing SX1278 Packet
                </div>
                <code className="block p-2 rounded-lg bg-[#050303] border border-white/10 nest-mono text-[11px] text-[#ffa657] break-all">
                  {simulatedLoraPacket}
                </code>
                <p className="text-[11px] text-white/55">
                  Flag <code className="text-white">{posFlag}</code> signals live vs. stored fallback to the Raspberry Pi shore monitor.
                </p>
              </div>
            </div>
          </div>

          <div className="nest-card-border">
            <div className="nest-card-surface p-4 space-y-2.5">
              <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-[#ea2845]" />
                MPU6050 Alert FSM
              </h3>
              <div className="flex items-center justify-between text-xs bg-black/50 rounded-xl p-2.5 border border-white/10">
                <span className="text-white/60">Simulated |a| Peak</span>
                <span
                  className={`nest-mono font-bold ${
                    simulatedAccelG > 2.5 ? "text-[#ea2845]" : "text-[#22c55e]"
                  }`}
                >
                  {simulatedAccelG.toFixed(2)} g
                </span>
              </div>
              <ol className="text-[11px] space-y-1.5 text-white/65">
                <li
                  className={`p-2.5 rounded-xl border ${
                    motionProfile === "DAMAGE_SCENARIO"
                      ? "border-[#ea2845] bg-[#ea2845]/15 text-white"
                      : "border-white/10 bg-black/40"
                  }`}
                >
                  <strong>Stage A (Damage):</strong> Simulated severe impact or sustained abnormal tilt; thresholds require sea trials.
                </li>
                <li
                  className={`p-2.5 rounded-xl border ${
                    motionProfile === "IMMOBILITY"
                      ? "border-[#f59e0b] bg-[#f59e0b]/15 text-white"
                      : "border-white/10 bg-black/40"
                  }`}
                >
                  <strong>Stage B (Immobility):</strong> Variance below threshold past timeout
                </li>
                <li
                  className={`p-2.5 rounded-xl border ${
                    motionProfile === "MANUAL_SOS"
                      ? "border-[#ea2845] bg-[#ea2845]/15 text-white"
                      : "border-white/10 bg-black/40"
                  }`}
                >
                  <strong>Stage C (Manual SOS):</strong> Digital interrupt GPIO32 → GND
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
