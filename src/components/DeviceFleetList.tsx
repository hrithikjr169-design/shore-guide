"use client";

import React from "react";
import {
  AlertTriangle,
  Battery,
  Compass,
  Radio,
  Satellite,
  Siren,
} from "lucide-react";
import { SHORE_WAYPOINTS } from "@/data/coastline";
import {
  findNearestCoastlinePoint,
  formatCompassCardinal,
  formatDistance,
  formatLoraPacket,
  formatRelativeAge,
} from "@/lib/navigation";
import type { FishermanUnit } from "@/types/telemetry";

interface DeviceFleetListProps {
  units: FishermanUnit[];
  selectedUnitId: string;
  onSelectUnit: (id: string) => void;
  nowMs: number;
}

export function DeviceFleetList({
  units,
  selectedUnitId,
  onSelectUnit,
  nowMs,
}: DeviceFleetListProps) {
  return (
    <div className="rounded-[24px] border border-border bg-card flex flex-col overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-background flex items-center justify-between">
        <div>
          <h3 className="fw-serif text-lg text-foreground">
            Wearable ESP32 Nodes ({units.length})
          </h3>
          <p className="text-[11px] text-muted">
            Select any fisherman unit to inspect shore bearing &amp; fix age
          </p>
        </div>
      </div>

      <div className="p-3 space-y-2.5 max-h-[545px] overflow-y-auto">
        {units.map((unit) => {
          const isSelected = unit.id === selectedUnitId;
          const activeLat = unit.gpsValid ? unit.lat : unit.storedLat;
          const activeLon = unit.gpsValid ? unit.lon : unit.storedLon;
          const nearest = findNearestCoastlinePoint(
            activeLat,
            activeLon,
            SHORE_WAYPOINTS
          );
          const hasAlert = unit.alertType !== "NONE";

          return (
            <button
              key={unit.id}
              type="button"
              onClick={() => onSelectUnit(unit.id)}
              className={`fw-sand-card w-full text-left p-4 transition-all block !rounded-2xl ${
                isSelected
                  ? "!border-[#280016] shadow-sm !bg-background"
                  : "hover:!border-[#c70b55]/45"
              }`}
            >
              <div className="fw-sand-card-glow">
                <span />
              </div>

              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="fw-mono text-xs font-bold text-foreground">
                      {unit.id}
                    </span>
                    <span className="text-xs text-muted">{unit.boatName}</span>
                  </div>
                  <div className="text-[11px] text-muted mt-0.5">
                    {unit.fisherman}
                  </div>
                </div>

                {hasAlert ? (
                  <span className="fw-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-accent-primary text-white animate-pulse">
                    <Siren className="w-3 h-3" />
                    {unit.alertType === "SOS_MANUAL"
                      ? "SOS"
                      : unit.alertType === "FALL_DETECTED"
                        ? "FALL"
                        : "IMMOB"}
                  </span>
                ) : !unit.gpsValid ? (
                  <span className="fw-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30">
                    <AlertTriangle className="w-3 h-3" />
                    STORED FIX
                  </span>
                ) : (
                  <span className="fw-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-[#20f116]/25 text-[#14532d] border border-[#20f116]/50">
                    <Satellite className="w-3 h-3" />
                    LIVE GPS
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                <div className="fw-mono text-foreground">
                  {activeLat.toFixed(4)}°N, {activeLon.toFixed(4)}°E
                </div>
                <div className="text-accent-primary font-medium flex items-center gap-1 justify-end">
                  <Compass className="w-3 h-3" />
                  {formatDistance(nearest.haversine.distanceM)} •{" "}
                  {Math.round(nearest.bearingDeg)}°{" "}
                  {formatCompassCardinal(nearest.bearingDeg)}
                </div>

                <div className="fw-mono text-muted flex items-center gap-1">
                  <Radio className="w-3 h-3" />
                  {unit.rssiDbm} dBm • {unit.snrDb.toFixed(1)} dB
                </div>
                <div className="fw-mono text-muted flex items-center gap-1 justify-end">
                  <Battery className="w-3 h-3" />
                  {unit.batteryV.toFixed(2)}V ({unit.batteryPct}%)
                </div>
              </div>

              <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between text-[10px] text-muted">
                <span>
                  {unit.gpsValid
                    ? `Fix: ${formatRelativeAge(unit.lastFixTs, nowMs)}`
                    : `GPS Lost — Age: ${formatRelativeAge(unit.lastFixTs, nowMs)}`}
                </span>
                <span className="fw-mono text-foreground/80 truncate max-w-[165px]">
                  {formatLoraPacket(unit)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
