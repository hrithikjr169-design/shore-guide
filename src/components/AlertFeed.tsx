"use client";

import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  Clock,
  Crosshair,
  ShieldCheck,
  Siren,
} from "lucide-react";
import { formatRelativeAge } from "@/lib/navigation";
import type { AlertEvent, AlertType, RescueStatus } from "@/types/telemetry";

interface AlertFeedProps {
  alerts: AlertEvent[];
  nowMs: number;
  onUpdateStatus: (alertId: string, status: RescueStatus) => void;
  onFocusDevice: (deviceId: string) => void;
}

const ALERT_BADGE: Record<
  Exclude<AlertType, "NONE">,
  {
    label: string;
    pinHint: string;
    className: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  SOS_MANUAL: {
    label: "MANUAL SOS",
    pinHint: "GPIO32 → GND",
    className: "bg-[#ea2845] text-white border-[#ea2845]",
    icon: Siren,
  },
  BOAT_DAMAGE_SUSPECTED: {
    label: "SUSPECTED BOAT DAMAGE / CAPSIZE",
    pinHint: "MPU6050 Impact",
    className: "bg-[#ea2845]/20 text-[#f47a87] border-[#ea2845]/45",
    icon: AlertTriangle,
  },
  IMMOBILITY: {
    label: "IMMOBILITY",
    pinHint: "MPU6050 Stillness",
    className: "bg-[#f59e0b]/20 text-[#fbbf24] border-[#f59e0b]/45",
    icon: Activity,
  },
};

export function AlertFeed({
  alerts,
  nowMs,
  onUpdateStatus,
  onFocusDevice,
}: AlertFeedProps) {
  const [statusFilter, setStatusFilter] = useState<"ALL" | RescueStatus>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | Exclude<AlertType, "NONE">>("ALL");

  const filtered = alerts.filter((a) => {
    if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
    if (typeFilter !== "ALL" && a.alertType !== typeFilter) return false;
    return true;
  });

  const activeCount = alerts.filter((a) => a.status === "ACTIVE").length;

  return (
    <div className="nest-card-border">
      <div className="nest-card-surface flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Siren
              className={`w-4 h-4 ${
                activeCount > 0 ? "text-[#ea2845] animate-pulse" : "text-white/70"
              }`}
            />
            <h3 className="text-base font-semibold text-white">
              Emergency Alert Center &amp; Rescue Log
            </h3>
            <span className="nest-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white/5 border border-white/15 text-white/70">
              {activeCount} active / {alerts.length} logged
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "ACTIVE", "ACKNOWLEDGED", "RESCUED"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`nest-mono px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                  statusFilter === st
                    ? "bg-white text-[#050303] border-white font-semibold"
                    : "bg-black/40 text-white/60 border-white/15 hover:text-white"
                }`}
              >
                {st === "ALL" ? "All Status" : st}
              </button>
            ))}

            <select
              aria-label="Filter alerts by trigger type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "ALL" | Exclude<AlertType, "NONE">)
              }
              className="nest-mono bg-[#141414] border border-white/15 rounded-full px-3 py-1 text-[11px] text-white"
            >
              <option value="ALL">All Triggers</option>
              <option value="SOS_MANUAL">Manual SOS</option>
              <option value="BOAT_DAMAGE_SUSPECTED">Boat Damage / Capsize</option>
              <option value="IMMOBILITY">Immobility</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-white/10 max-h-[380px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center nest-mono text-xs text-white/55">
              No alert events logged yet. Use the Live Demo Mode panel above to trigger a test SOS, Boat Damage, or Immobility packet.
            </div>
          ) : (
            filtered.map((alert) => {
              const meta = ALERT_BADGE[alert.alertType];
              const Icon = meta.icon;
              return (
                <div
                  key={alert.id}
                  className={`p-4 transition-colors ${
                    alert.status === "ACTIVE"
                      ? "bg-[#ea2845]/[0.09]"
                      : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`nest-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] border ${meta.className}`}
                        >
                          <Icon className="w-3 h-3" />
                          {meta.label}
                        </span>
                        <span className="nest-mono text-xs font-bold text-white">
                          {alert.deviceId}
                        </span>
                        <span className="text-xs text-white/60">
                          • {alert.boatName}
                        </span>
                        <span
                          className={`nest-mono text-[10px] px-2 py-0.5 rounded-full border ${
                            alert.positionFlag === "CURRENT_FIX"
                              ? "bg-[#22c55e]/15 text-[#4ade80] border-[#22c55e]/35"
                              : "bg-[#f59e0b]/15 text-[#fbbf24] border-[#f59e0b]/35"
                          }`}
                        >
                          {alert.positionFlag === "CURRENT_FIX"
                            ? "CURRENT GPS"
                            : alert.positionFlag === "NO_FIX" ? "NO GPS FIX" : "STORED FALLBACK"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
                        <span className="nest-mono text-white">
                          {alert.positionFlag === "NO_FIX" ? "Coordinates unavailable" : `${alert.lat.toFixed(5)}°N, ${alert.lon.toFixed(5)}°E`}
                        </span>
                        <span>Source: {meta.pinHint}</span>
                        <span className="nest-mono">RSSI: {alert.rssiDbm} dBm</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatRelativeAge(alert.timestamp, nowMs)}
                        </span>
                      </div>

                      {(alert.operatorNote || alert.acknowledgedAt) && (
                        <div className="text-[11px] text-[#f47a87] pt-0.5">
                          {alert.acknowledgedAt && (
                            <span>
                              Ack {formatRelativeAge(alert.acknowledgedAt, nowMs)}
                            </span>
                          )}
                          {alert.operatorNote && (
                            <span className="text-white/90">
                              {alert.acknowledgedAt ? " • " : ""}
                              Note: {alert.operatorNote}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onFocusDevice(alert.deviceId)}
                        className="nest-btn nest-btn-dark px-3 py-1.5 text-[11px]"
                      >
                        <Crosshair className="w-3 h-3" />
                        Locate
                      </button>

                      {alert.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(alert.id, "ACKNOWLEDGED")}
                          className="nest-btn nest-btn-light px-3 py-1.5 text-[11px]"
                        >
                          <Check className="w-3 h-3" />
                          Acknowledge
                        </button>
                      )}

                      {alert.status !== "RESCUED" ? (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(alert.id, "RESCUED")}
                          className="nest-btn nest-btn-crimson px-3 py-1.5 text-[11px]"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          Mark Rescued
                        </button>
                      ) : (
                        <span className="nest-mono px-2.5 py-1 rounded-full text-[10px] bg-[#22c55e]/15 text-[#4ade80] border border-[#22c55e]/35">
                          Rescued / Closed
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
