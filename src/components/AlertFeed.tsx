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
    className: "bg-accent-primary text-white border-accent-primary",
    icon: Siren,
  },
  FALL_DETECTED: {
    label: "FALL DETECTED",
    pinHint: "MPU6050 Impact",
    className: "bg-accent-primary/15 text-accent-primary border-accent-primary/40",
    icon: AlertTriangle,
  },
  IMMOBILITY: {
    label: "IMMOBILITY",
    pinHint: "MPU6050 Stillness",
    className: "bg-accent-tertiary/15 text-accent-tertiary border-accent-tertiary/40",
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
    <div className="rounded-[24px] border border-border bg-card flex flex-col overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-background">
        <div className="flex items-center gap-2.5">
          <Siren
            className={`w-4 h-4 ${
              activeCount > 0 ? "text-accent-primary animate-pulse" : "text-foreground"
            }`}
          />
          <h3 className="fw-serif text-lg text-foreground">
            Emergency Alert Center &amp; Rescue Log
          </h3>
          <span className="fw-mono text-[11px] px-2.5 py-0.5 rounded-full bg-card border border-border text-muted">
            {activeCount} active / {alerts.length} logged
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["ALL", "ACTIVE", "ACKNOWLEDGED", "RESCUED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`fw-mono px-2.5 py-1 rounded-full text-[11px] border transition-colors ${
                statusFilter === st
                  ? "bg-[#280016] text-white border-[#280016]"
                  : "bg-card text-muted border-border hover:text-foreground"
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
            className="fw-mono bg-card border border-border rounded-full px-3 py-1 text-[11px] text-foreground"
          >
            <option value="ALL">All Triggers</option>
            <option value="SOS_MANUAL">Manual SOS</option>
            <option value="FALL_DETECTED">Fall Detection</option>
            <option value="IMMOBILITY">Immobility</option>
          </select>
        </div>
      </div>

      <div className="divide-y divide-border max-h-[380px] overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            No alert events logged yet. Use the <strong>Live Demo Mode</strong> crimson panel above to trigger a test SOS, Fall, or Immobility packet.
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
                    ? "bg-[#c70b55]/[0.06]"
                    : "bg-background/60 hover:bg-background"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`fw-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] border ${meta.className}`}
                      >
                        <Icon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      <span className="fw-mono text-xs font-bold text-foreground">
                        {alert.deviceId}
                      </span>
                      <span className="text-xs text-muted">• {alert.boatName}</span>
                      <span
                        className={`fw-mono text-[10px] px-2 py-0.5 rounded-full border ${
                          alert.positionFlag === "CURRENT_FIX"
                            ? "bg-[#20f116]/20 text-[#14532d] border-[#20f116]/40"
                            : "bg-accent-tertiary/15 text-accent-tertiary border-accent-tertiary/30"
                        }`}
                      >
                        {alert.positionFlag === "CURRENT_FIX"
                          ? "CURRENT GPS"
                          : "STORED FALLBACK"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                      <span className="fw-mono text-foreground">
                        {alert.lat.toFixed(5)}°N, {alert.lon.toFixed(5)}°E
                      </span>
                      <span>Source: {meta.pinHint}</span>
                      <span className="fw-mono">RSSI: {alert.rssiDbm} dBm</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeAge(alert.timestamp, nowMs)}
                      </span>
                    </div>

                    {(alert.operatorNote || alert.acknowledgedAt) && (
                      <div className="text-[11px] text-accent-primary pt-0.5">
                        {alert.acknowledgedAt && (
                          <span>
                            Ack {formatRelativeAge(alert.acknowledgedAt, nowMs)}
                          </span>
                        )}
                        {alert.operatorNote && (
                          <span className="text-foreground">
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
                      className="fw-pill fw-pill-outline h-8 px-3 text-[11px]"
                    >
                      <Crosshair className="w-3 h-3" />
                      Locate
                    </button>

                    {alert.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(alert.id, "ACKNOWLEDGED")}
                        className="fw-pill fw-pill-dark h-8 px-3 text-[11px]"
                      >
                        <Check className="w-3 h-3" />
                        Acknowledge
                      </button>
                    )}

                    {alert.status !== "RESCUED" ? (
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(alert.id, "RESCUED")}
                        className="fw-pill fw-pill-berry h-8 px-3 text-[11px]"
                      >
                        <ShieldCheck className="w-3 h-3" />
                        Mark Rescued
                      </button>
                    ) : (
                      <span className="fw-mono px-2.5 py-1 rounded-full text-[10px] bg-[#20f116]/25 text-[#14532d] border border-[#20f116]/50">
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
  );
}
