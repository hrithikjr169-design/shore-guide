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
    <div className="nest-card-border">
      <div className="nest-card-surface flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">
              Wearable ESP32 Nodes ({units.length})
            </h3>
            <p className="nest-mono text-[11px] text-white/55 mt-0.5">
              Select node to inspect shore bearing &amp; fix age
            </p>
          </div>
        </div>

        <div className="p-3 space-y-2.5 max-h-[555px] overflow-y-auto">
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
                className={`w-full text-left p-4 rounded-2xl border transition-all block ${
                  isSelected
                    ? "bg-[#221c1d] border-[#ea2845] shadow-[0_0_24px_rgba(234,40,69,0.18)]"
                    : "bg-[#141414] border-white/10 hover:border-white/25 hover:bg-[#1a1a1a]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="nest-mono text-xs font-bold text-white">
                        {unit.id}
                      </span>
                      <span className="text-xs text-white/60">
                        {unit.boatName}
                      </span>
                    </div>
                    <div className="text-[11px] text-white/55 mt-0.5">
                      {unit.fisherman}
                    </div>
                  </div>

                  {hasAlert ? (
                    <span className="nest-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-[#ea2845] text-white animate-pulse">
                      <Siren className="w-3 h-3" />
                      {unit.alertType === "SOS_MANUAL"
                        ? "SOS"
                        : unit.alertType === "FALL_DETECTED"
                          ? "FALL"
                          : "IMMOB"}
                    </span>
                  ) : !unit.gpsValid ? (
                    <span className="nest-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-[#f59e0b]/20 text-[#fbbf24] border border-[#f59e0b]/40">
                      <AlertTriangle className="w-3 h-3" />
                      STORED FIX
                    </span>
                  ) : (
                    <span className="nest-mono inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] bg-[#22c55e]/15 text-[#4ade80] border border-[#22c55e]/35">
                      <Satellite className="w-3 h-3" />
                      LIVE GPS
                    </span>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                  <div className="nest-mono text-white">
                    {activeLat.toFixed(4)}°N, {activeLon.toFixed(4)}°E
                  </div>
                  <div className="text-[#4ade80] font-medium flex items-center gap-1 justify-end">
                    <Compass className="w-3 h-3" />
                    {formatDistance(nearest.haversine.distanceM)} •{" "}
                    {Math.round(nearest.bearingDeg)}°{" "}
                    {formatCompassCardinal(nearest.bearingDeg)}
                  </div>

                  <div className="nest-mono text-white/60 flex items-center gap-1">
                    <Radio className="w-3 h-3" />
                    {unit.rssiDbm} dBm • {unit.snrDb.toFixed(1)} dB
                  </div>
                  <div className="nest-mono text-white/60 flex items-center gap-1 justify-end">
                    <Battery className="w-3 h-3" />
                    {unit.batteryV.toFixed(2)}V ({unit.batteryPct}%)
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-white/55">
                  <span>
                    {unit.gpsValid
                      ? `Fix: ${formatRelativeAge(unit.lastFixTs, nowMs)}`
                      : `GPS Lost — Age: ${formatRelativeAge(unit.lastFixTs, nowMs)}`}
                  </span>
                  <span className="nest-mono text-white/80 truncate max-w-[165px]">
                    {formatLoraPacket(unit)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
