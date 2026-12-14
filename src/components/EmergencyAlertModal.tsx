"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Crosshair,
  Radio,
  ShieldCheck,
  Siren,
  X,
} from "lucide-react";
import { NestAuroraBackground } from "@/components/NestAuroraBackground";
import { SHORE_WAYPOINTS } from "@/data/coastline";
import {
  findNearestCoastlinePoint,
  formatCompassCardinal,
  formatDistance,
  formatRelativeAge,
} from "@/lib/navigation";
import type { AlertEvent, RescueStatus } from "@/types/telemetry";

interface EmergencyAlertModalProps {
  alert: AlertEvent | null;
  nowMs: number;
  onAcknowledge: (alertId: string, status: RescueStatus, note?: string) => void;
  onFocusMap: (deviceId: string) => void;
  onDismiss: () => void;
}

export function EmergencyAlertModal({
  alert,
  nowMs,
  onAcknowledge,
  onFocusMap,
  onDismiss,
}: EmergencyAlertModalProps) {
  const [operatorNote, setOperatorNote] = useState("");

  if (!alert) return null;

  const nearest = findNearestCoastlinePoint(
    alert.lat,
    alert.lon,
    SHORE_WAYPOINTS
  );

  const label =
    alert.alertType === "SOS_MANUAL"
      ? "Manual SOS Distress (GPIO32 → GND)"
      : alert.alertType === "BOAT_DAMAGE_SUSPECTED"
        ? "Suspected Boat Damage / Capsize (MPU6050)"
        : "Prolonged Immobility Alert (MPU6050)";

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
    >
      <div className="max-w-lg w-full rounded-[28px] border border-[#ea2845]/60 bg-[#0b0b0b] shadow-[0_25px_70px_rgba(234,40,69,0.3)] overflow-hidden">
        {/* Crimson Aurora Header */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#050303] via-[#780f20] to-[#050303] border-b border-white/15 px-5 py-4 flex items-center justify-between gap-3">
          <NestAuroraBackground />
          <div className="relative z-10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#ea2845] text-white flex items-center justify-center shrink-0 animate-pulse">
              {alert.alertType === "SOS_MANUAL" ? (
                <Siren className="w-5 h-5" />
              ) : alert.alertType === "BOAT_DAMAGE_SUSPECTED" ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <Activity className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="nest-mono text-[10px] uppercase tracking-wider text-[#f47a87] block">
                {"{ RASPBERRY PI PRIORITY DISTRESS }"}
              </span>
              <h2
                id="emergency-modal-title"
                className="text-base sm:text-lg font-semibold text-white"
              >
                {label}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="relative z-10 p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10"
            aria-label="Minimize alert modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#141414] border border-white/15 p-4">
            <div>
              <div className="nest-mono text-[10px] uppercase text-white/50">
                Node &amp; Vessel
              </div>
              <div className="nest-mono font-bold text-white text-sm mt-0.5">
                {alert.deviceId}
              </div>
              <div className="text-white/65">{alert.boatName}</div>
            </div>
            <div>
              <div className="nest-mono text-[10px] uppercase text-white/50">
                Coordinates &amp; Flag
              </div>
              <div className="nest-mono font-bold text-white mt-0.5">
                {alert.positionFlag === "NO_FIX" ? "Coordinates unavailable" : `${alert.lat.toFixed(5)}°N, ${alert.lon.toFixed(5)}°E`}
              </div>
              <span
                className={`nest-mono inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] ${
                  alert.positionFlag === "CURRENT_FIX"
                    ? "bg-[#22c55e]/20 text-[#4ade80]"
                    : "bg-[#f59e0b]/20 text-[#fbbf24]"
                }`}
              >
                {alert.positionFlag === "CURRENT_FIX"
                  ? "CURRENT GPS FIX"
                  : alert.positionFlag === "NO_FIX" ? "NO GPS FIX" : "STORED LAST-KNOWN"}
              </span>
            </div>

            <div>
              <div className="nest-mono text-[10px] uppercase text-white/50">
                Nearest Shore
              </div>
              <div className="text-[#4ade80] font-semibold mt-0.5">
                {alert.positionFlag === "NO_FIX" ? "Unavailable" : nearest.waypoint.name}
              </div>
              <div className="nest-mono text-white">
                {alert.positionFlag === "NO_FIX" ? "Awaiting location" : `${formatDistance(nearest.haversine.distanceM)} @ ${Math.round(nearest.bearingDeg)}° ${formatCompassCardinal(nearest.bearingDeg)}`}
              </div>
            </div>

            <div>
              <div className="nest-mono text-[10px] uppercase text-white/50">
                Signal &amp; Elapsed
              </div>
              <div className="nest-mono text-white mt-0.5 flex items-center gap-1">
                <Radio className="w-3.5 h-3.5 text-[#ea2845]" />
                {alert.rssiDbm} dBm
              </div>
              <div className="text-white/60 mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatRelativeAge(alert.timestamp, nowMs)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="operator-rescue-note"
              className="nest-mono text-[11px] uppercase text-white/60 block"
            >
              Shore Operator Rescue Note (Persisted on Raspberry Pi)
            </label>
            <input
              id="operator-rescue-note"
              type="text"
              value={operatorNote}
              onChange={(e) => setOperatorNote(e.target.value)}
              placeholder="e.g., Dispatched coastal patrol boat from Vizhinjam Harbour"
              className="w-full rounded-2xl bg-[#181818] border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-white/40"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                onFocusMap(alert.deviceId);
                onDismiss();
              }}
              className="nest-btn nest-btn-dark px-4 py-2.5 text-xs"
            >
              <Crosshair className="w-3.5 h-3.5" />
              Focus Map
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onAcknowledge(
                    alert.id,
                    "ACKNOWLEDGED",
                    operatorNote.trim() || undefined
                  );
                  setOperatorNote("");
                }}
                className="nest-btn nest-btn-light px-4 py-2.5 text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                Acknowledge
              </button>

              <button
                type="button"
                onClick={() => {
                  onAcknowledge(
                    alert.id,
                    "RESCUED",
                    operatorNote.trim() || "Rescue confirmed"
                  );
                  setOperatorNote("");
                }}
                className="nest-btn nest-btn-crimson px-4 py-2.5 text-xs"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Mark Rescued
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
