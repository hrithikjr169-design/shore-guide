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
      : alert.alertType === "FALL_DETECTED"
        ? "Overboard / Fall Impact (MPU6050)"
        : "Prolonged Immobility Alert (MPU6050)";

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[#280016]/65 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
    >
      <div className="max-w-lg w-full rounded-[24px] border border-[#e2ddd8] bg-background shadow-2xl overflow-hidden">
        {/* Crimson Gradient Distress Header */}
        <div className="fw-crimson-panel px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white text-[#c70b55] flex items-center justify-center shrink-0 animate-pulse">
              {alert.alertType === "SOS_MANUAL" ? (
                <Siren className="w-5 h-5" />
              ) : alert.alertType === "FALL_DETECTED" ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <Activity className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="fw-mono text-[10px] uppercase tracking-wider text-[#ffc0e7] block">
                Raspberry Pi Priority Distress Alert
              </span>
              <h2
                id="emergency-modal-title"
                className="fw-serif text-lg sm:text-xl text-white"
              >
                {label}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 rounded-full text-[#ffc0e7] hover:bg-white/15"
            aria-label="Minimize alert modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-card border border-border p-4">
            <div>
              <div className="fw-mono text-[10px] uppercase text-muted">Node &amp; Vessel</div>
              <div className="fw-mono font-bold text-foreground text-sm mt-0.5">
                {alert.deviceId}
              </div>
              <div className="text-muted">{alert.boatName}</div>
            </div>
            <div>
              <div className="fw-mono text-[10px] uppercase text-muted">Coordinates &amp; Flag</div>
              <div className="fw-mono font-bold text-foreground mt-0.5">
                {alert.lat.toFixed(5)}°N, {alert.lon.toFixed(5)}°E
              </div>
              <span
                className={`fw-mono inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] ${
                  alert.positionFlag === "CURRENT_FIX"
                    ? "bg-[#20f116]/25 text-[#14532d]"
                    : "bg-accent-tertiary/15 text-accent-tertiary"
                }`}
              >
                {alert.positionFlag === "CURRENT_FIX"
                  ? "CURRENT GPS FIX"
                  : "STORED LAST-KNOWN"}
              </span>
            </div>

            <div>
              <div className="fw-mono text-[10px] uppercase text-muted">Nearest Shore</div>
              <div className="text-accent-primary font-semibold mt-0.5">
                {nearest.waypoint.name}
              </div>
              <div className="fw-mono text-foreground">
                {formatDistance(nearest.haversine.distanceM)} @{" "}
                {Math.round(nearest.bearingDeg)}°{" "}
                {formatCompassCardinal(nearest.bearingDeg)}
              </div>
            </div>

            <div>
              <div className="fw-mono text-[10px] uppercase text-muted">Signal &amp; Elapsed</div>
              <div className="fw-mono text-foreground mt-0.5 flex items-center gap-1">
                <Radio className="w-3.5 h-3.5 text-accent-primary" />
                {alert.rssiDbm} dBm
              </div>
              <div className="text-muted mt-0.5 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatRelativeAge(alert.timestamp, nowMs)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="operator-rescue-note"
              className="fw-mono text-[11px] uppercase text-muted block"
            >
              Shore Operator Rescue Note (Persisted on Raspberry Pi)
            </label>
            <input
              id="operator-rescue-note"
              type="text"
              value={operatorNote}
              onChange={(e) => setOperatorNote(e.target.value)}
              placeholder="e.g., Dispatched coastal patrol boat from Vizhinjam Harbour"
              className="w-full rounded-xl bg-card border border-border px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={() => {
                onFocusMap(alert.deviceId);
                onDismiss();
              }}
              className="fw-pill fw-pill-outline h-10 px-4 text-xs"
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
                className="fw-pill fw-pill-dark h-10 px-4 text-xs"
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
                className="fw-pill fw-pill-berry h-10 px-4 text-xs"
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
