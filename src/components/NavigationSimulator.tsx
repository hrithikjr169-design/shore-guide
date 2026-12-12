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
type MotionProfile = "NORMAL" | "FALL_SEQUENCE" | "IMMOBILITY" | "MANUAL_SOS";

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
      : motionProfile === "FALL_SEQUENCE"
        ? "FALL_DETECTED"
        : motionProfile === "IMMOBILITY"
          ? "IMMOBILITY"
          : "NONE";

  const simulatedAccelG =
    motionProfile === "FALL_SEQUENCE"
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
      <div className="rounded-[24px] border border-border bg-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="fw-mono text-xs uppercase text-accent-primary">
            Wearable Firmware Guidance Logic
          </div>
          <h2 className="fw-serif text-3xl sm:text-4xl text-foreground">
            Direction-to-Land &amp; OLED Simulator
          </h2>
          <p className="text-xs sm:text-sm text-muted max-w-2xl">
            Interactive simulator of the ESP32 calculation: Haversine shore distance, QMC5883L heading with calibration &amp; magnetic declination, relative turn angle δ, and MPU6050 / GPIO32 alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="fw-mono text-xs text-muted">Sync from live fleet:</span>
          {units.map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => syncFromFleetUnit(u.id)}
              className="fw-pill fw-pill-outline h-8 px-3 text-xs"
            >
              {u.id}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-Column Interactive Bench */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Sensor Inputs & Controls */}
        <div className="lg:col-span-5 rounded-[24px] border border-border bg-card p-6 space-y-5">
          <h3 className="fw-serif text-xl text-foreground flex items-center gap-2">
            <Cpu className="w-4 h-4 text-accent-primary" />
            Wearable Sensor Inputs
          </h3>

          {/* GPS Fix State */}
          <div className="space-y-2">
            <label className="fw-mono text-xs uppercase text-muted flex items-center gap-1.5">
              <Satellite className="w-3.5 h-3.5 text-accent-primary" />
              NEO-6M GPS State (UART2 RX2=GPIO16, TX2=GPIO17)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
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
                  className={`fw-pill h-9 px-2 text-xs border ${
                    gpsState === opt.id
                      ? "bg-[#280016] text-white border-[#280016]"
                      : "bg-background text-muted border-border hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {gpsState === "STORED_FALLBACK" && (
              <div className="pt-1">
                <div className="flex justify-between text-[11px] text-accent-tertiary mb-1">
                  <span>Last-Known Stored Coordinate Age</span>
                  <span className="fw-mono">{fixAgeSeconds}s old</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={600}
                  value={fixAgeSeconds}
                  onChange={(e) => setFixAgeSeconds(Number(e.target.value))}
                  className="w-full accent-[#b45309]"
                />
              </div>
            )}
          </div>

          {/* Lat / Lon Sliders */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-muted">Latitude (°N)</span>
                <span className="fw-mono text-foreground">{lat.toFixed(4)}°</span>
              </div>
              <input
                type="range"
                min={8.35}
                max={8.52}
                step={0.0005}
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                disabled={gpsState === "NO_FIX_COLD"}
                className="w-full accent-[#c70b55] disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-muted">Longitude (°E)</span>
                <span className="fw-mono text-foreground">{lon.toFixed(4)}°</span>
              </div>
              <input
                type="range"
                min={76.84}
                max={76.96}
                step={0.0005}
                value={lon}
                onChange={(e) => setLon(Number(e.target.value))}
                disabled={gpsState === "NO_FIX_COLD"}
                className="w-full accent-[#c70b55] disabled:opacity-40"
              />
            </div>
          </div>

          {/* Coastline Destination */}
          <div>
            <label
              htmlFor="sim-coast-target"
              className="fw-mono text-xs uppercase text-muted block mb-1.5"
            >
              Stored Coastline / Preset Harbour Target
            </label>
            <select
              id="sim-coast-target"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-xs text-foreground"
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
          <div className="space-y-3 pt-3 border-t border-border">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-muted">
                  QMC5883L Raw Heading (<code className="text-foreground">H_raw</code>)
                </span>
                <span className="fw-mono text-accent-primary font-semibold">
                  {rawHeading}° {formatCompassCardinal(rawHeading)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={359}
                value={rawHeading}
                onChange={(e) => setRawHeading(Number(e.target.value))}
                className="w-full accent-[#280016]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-muted">Cal Offset</span>
                  <span className="fw-mono text-foreground">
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
                  className="w-full accent-[#280016]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-muted">Declination D</span>
                  <span className="fw-mono text-foreground">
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
                  className="w-full accent-[#280016]"
                />
              </div>
            </div>
          </div>

          {/* MPU6050 & GPIO32 Alert Simulator */}
          <div className="space-y-2 pt-3 border-t border-border">
            <label className="fw-mono text-xs uppercase text-muted flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-accent-primary" />
              MPU6050 Motion &amp; GPIO32 SOS Trigger
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMotionProfile("NORMAL")}
                className={`fw-pill h-9 px-2.5 text-xs border ${
                  motionProfile === "NORMAL"
                    ? "bg-[#280016] text-white border-[#280016]"
                    : "bg-background text-muted border-border hover:text-foreground"
                }`}
              >
                Normal Wave
              </button>
              <button
                type="button"
                onClick={() => setMotionProfile("MANUAL_SOS")}
                className={`fw-pill h-9 px-2.5 text-xs border ${
                  motionProfile === "MANUAL_SOS"
                    ? "fw-pill-berry"
                    : "bg-background text-muted border-border hover:text-foreground"
                }`}
              >
                <Siren className="w-3.5 h-3.5" />
                SOS (GPIO32)
              </button>
              <button
                type="button"
                onClick={() => setMotionProfile("FALL_SEQUENCE")}
                className={`fw-pill h-9 px-2.5 text-xs border ${
                  motionProfile === "FALL_SEQUENCE"
                    ? "fw-pill-berry"
                    : "bg-background text-muted border-border hover:text-foreground"
                }`}
              >
                Fall + Impact
              </button>
              <button
                type="button"
                onClick={() => setMotionProfile("IMMOBILITY")}
                className={`fw-pill h-9 px-2.5 text-xs border ${
                  motionProfile === "IMMOBILITY"
                    ? "bg-accent-tertiary text-white border-accent-tertiary"
                    : "bg-background text-muted border-border hover:text-foreground"
                }`}
              >
                Immobility
              </button>
            </div>
          </div>
        </div>

        {/* Center: 0.96" OLED Hardware Mockup + Compass Rose */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-[24px] border border-border bg-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="fw-mono text-[11px] uppercase text-muted">
                0.96&quot; I2C OLED (SSD1306 128×64)
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`fw-mono inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                    activeAlert !== "NONE"
                      ? "bg-accent-primary text-white animate-pulse"
                      : "bg-background border border-border text-muted"
                  }`}
                >
                  <Bell className="w-3 h-3" />
                  GPIO26 {activeAlert !== "NONE" ? "BUZZ" : "IDLE"}
                </span>
                <span
                  className={`inline-block w-2.5 h-2.5 rounded-full ${
                    activeAlert !== "NONE"
                      ? "bg-accent-primary animate-ping"
                      : "bg-accent-safe"
                  }`}
                  title="Status LED on GPIO25"
                />
              </div>
            </div>

            {/* Hardware OLED Display Bezel */}
            <div className="rounded-2xl bg-[#18000d] border-4 border-[#280016] p-4 shadow-inner">
              <div className="rounded-lg bg-[#050e1c] border border-[#1a3a5c] p-3.5 fw-mono text-[#7dd3fc] min-h-[188px] flex flex-col justify-between">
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
                        ? "bg-[#c70b55] text-white px-1.5 rounded font-bold"
                        : "text-[#7dd3fc]"
                    }
                  >
                    {activeAlert === "SOS_MANUAL"
                      ? "SOS TX!"
                      : activeAlert === "FALL_DETECTED"
                        ? "FALL!"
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

          {/* Dual-Ring Compass & Bearing SVG */}
          <div className="rounded-[24px] border border-border bg-card p-5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <span className="fw-mono text-[11px] uppercase text-muted">
                Heading (H) vs. Shore Bearing (θ)
              </span>
              <span className="fw-mono text-xs text-accent-primary font-semibold">
                δ = {Math.round(deltaTurn)}°
              </span>
            </div>

            <svg viewBox="0 0 220 220" className="w-52 h-52">
              <circle
                cx="110"
                cy="110"
                r="92"
                fill="#f9f7f5"
                stroke="#e2ddd8"
                strokeWidth="2"
              />
              <circle
                cx="110"
                cy="110"
                r="66"
                fill="none"
                stroke="#e2ddd8"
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
                  fill={c.label === "N" ? "#c70b55" : "#756c6e"}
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
                  stroke="#b45309"
                  strokeWidth="2.5"
                />
                <polygon points="110,36 104,50 116,50" fill="#b45309" />
              </g>

              {gpsState !== "NO_FIX_COLD" && (
                <g transform={`rotate(${navResult.bearingDeg} 110 110)`}>
                  <line
                    x1="110"
                    y1="110"
                    x2="110"
                    y2="30"
                    stroke="#c70b55"
                    strokeWidth="3"
                  />
                  <polygon points="110,20 103,36 117,36" fill="#c70b55" />
                </g>
              )}

              <circle cx="110" cy="110" r="6" fill="#280016" />
            </svg>

            <div className="flex flex-wrap justify-center gap-4 text-[11px] mt-1">
              <span className="flex items-center gap-1.5 text-accent-tertiary font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-accent-tertiary" />
                Heading H ({calibratedH.toFixed(1)}°)
              </span>
              <span className="flex items-center gap-1.5 text-accent-primary font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-accent-primary" />
                Bearing θ ({navResult.bearingDeg.toFixed(1)}°)
              </span>
            </div>
          </div>
        </div>

        {/* Right: Live Firmware Math & Alert FSM */}
        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-[24px] border border-border bg-card p-5 space-y-3">
            <h3 className="fw-serif text-xl text-foreground flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-accent-primary" />
              Firmware Math
            </h3>

            <div className="rounded-2xl bg-background border border-border p-3.5 text-xs space-y-1.5 fw-mono">
              <div className="text-muted text-[10px] uppercase">
                1. Haversine (R = {EARTH_RADIUS_M.toLocaleString()} m)
              </div>
              <div>Δφ = {navResult.haversine.deltaPhiRad.toFixed(5)} rad</div>
              <div>Δλ = {navResult.haversine.deltaLambdaRad.toFixed(5)} rad</div>
              <div>a = {navResult.haversine.a.toExponential(3)}</div>
              <div>c = {navResult.haversine.c.toFixed(6)} rad</div>
              <div className="text-accent-primary font-bold pt-1 border-t border-border">
                d = {formatDistance(navResult.haversine.distanceM)}
              </div>
            </div>

            <div className="rounded-2xl bg-background border border-border p-3.5 text-xs space-y-1.5 fw-mono">
              <div className="text-muted text-[10px] uppercase">
                2. Turn Angle δ
              </div>
              <div>
                H = ({rawHeading} + {calibrationOffset} + {magneticDeclination}) mod 360
              </div>
              <div className="text-accent-tertiary">H = {calibratedH.toFixed(1)}°</div>
              <div>θ = {navResult.bearingDeg.toFixed(1)}°</div>
              <div className="text-accent-primary font-bold pt-1 border-t border-border">
                δ = (θ − H + 360) mod 360 = {deltaTurn.toFixed(1)}°
              </div>
            </div>

            <div className="rounded-2xl bg-background border border-border p-3.5 text-xs space-y-1.5">
              <div className="fw-mono text-muted text-[10px] uppercase flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-accent-primary" />
                3. Outgoing SX1278 Packet
              </div>
              <code className="block p-2 rounded-xl bg-card border border-border fw-mono text-[11px] text-foreground break-all">
                {simulatedLoraPacket}
              </code>
              <p className="text-[11px] text-muted">
                Flag <code className="text-foreground">{posFlag}</code> signals live vs. stored fallback to the Raspberry Pi shore monitor.
              </p>
            </div>
          </div>

          <div className="rounded-[24px] border border-border bg-card p-5 space-y-2.5">
            <h3 className="fw-serif text-lg text-foreground flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-accent-primary" />
              MPU6050 Alert FSM
            </h3>
            <div className="flex items-center justify-between text-xs bg-background rounded-xl p-2.5 border border-border">
              <span className="text-muted">Simulated |a| Peak</span>
              <span
                className={`fw-mono font-bold ${
                  simulatedAccelG > 2.5
                    ? "text-accent-primary"
                    : "text-accent-safe"
                }`}
              >
                {simulatedAccelG.toFixed(2)} g
              </span>
            </div>
            <ol className="text-[11px] space-y-1.5 text-muted">
              <li
                className={`p-2.5 rounded-xl border ${
                  motionProfile === "FALL_SEQUENCE"
                    ? "border-accent-primary bg-accent-primary/10 text-foreground"
                    : "border-border bg-background"
                }`}
              >
                <strong>Stage A (Fall):</strong> Free-fall (&lt;0.4g) → Impact (&gt;2.8g) → Stillness
              </li>
              <li
                className={`p-2.5 rounded-xl border ${
                  motionProfile === "IMMOBILITY"
                    ? "border-accent-tertiary bg-accent-tertiary/10 text-foreground"
                    : "border-border bg-background"
                }`}
              >
                <strong>Stage B (Immobility):</strong> Variance below threshold past timeout
              </li>
              <li
                className={`p-2.5 rounded-xl border ${
                  motionProfile === "MANUAL_SOS"
                    ? "border-accent-primary bg-accent-primary/10 text-foreground"
                    : "border-border bg-background"
                }`}
              >
                <strong>Stage C (Manual SOS):</strong> Digital interrupt GPIO32 → GND
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
