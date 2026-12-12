"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Compass,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Radio,
} from "lucide-react";
import { COASTLINE_POLYLINE, SHORE_WAYPOINTS } from "@/data/coastline";
import {
  findNearestCoastlinePoint,
  formatCompassCardinal,
  formatDistance,
  formatRelativeAge,
} from "@/lib/navigation";
import type { FishermanUnit } from "@/types/telemetry";

interface LeafletShoreMapInnerProps {
  units: FishermanUnit[];
  selectedUnitId: string;
  onSelectUnit: (id: string) => void;
  nowMs: number;
}

type MapLayerMode = "OSM_LIGHT" | "OSM_DARK" | "OFFLINE_VECTOR";

const DEFAULT_CENTER: [number, number] = [8.438, 76.922];
const DEFAULT_ZOOM = 12;

export default function LeafletShoreMapInner({
  units,
  selectedUnitId,
  onSelectUnit,
  nowMs,
}: LeafletShoreMapInnerProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const staticOverlayGroupRef = useRef<L.LayerGroup | null>(null);
  const dynamicGroupRef = useRef<L.LayerGroup | null>(null);

  const [layerMode, setLayerMode] = useState<MapLayerMode>("OSM_LIGHT");
  const [showRangeRings, setShowRangeRings] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [tileWarning, setTileWarning] = useState(false);

  const selectedUnit = units.find((u) => u.id === selectedUnitId) ?? units[0];
  const selectedActiveLat = selectedUnit
    ? selectedUnit.gpsValid
      ? selectedUnit.lat
      : selectedUnit.storedLat
    : DEFAULT_CENTER[0];
  const selectedActiveLon = selectedUnit
    ? selectedUnit.gpsValid
      ? selectedUnit.lon
      : selectedUnit.storedLon
    : DEFAULT_CENTER[1];

  const selectedNearestShore = useMemo(() => {
    if (!selectedUnit) return null;
    return findNearestCoastlinePoint(
      selectedActiveLat,
      selectedActiveLon,
      SHORE_WAYPOINTS
    );
  }, [selectedUnit, selectedActiveLat, selectedActiveLon]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
      attributionControl: true,
    });

    const staticGroup = L.layerGroup().addTo(map);
    const dynamicGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    staticOverlayGroupRef.current = staticGroup;
    dynamicGroupRef.current = dynamicGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      staticOverlayGroupRef.current = null;
      dynamicGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    setTileWarning(false);

    if (layerMode !== "OFFLINE_VECTOR") {
      const tileLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 18,
        }
      );
      let errCount = 0;
      tileLayer.on("tileerror", () => {
        errCount += 1;
        if (errCount >= 3) {
          setTileWarning(true);
        }
      });
      tileLayer.addTo(map);
      tileLayerRef.current = tileLayer;
    }
  }, [layerMode]);

  useEffect(() => {
    const group = staticOverlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const landCoords: [number, number][] = [
      ...COASTLINE_POLYLINE,
      [8.32, 77.12],
      [8.56, 77.12],
    ];
    L.polygon(landCoords, {
      color: "#280016",
      weight: 1.5,
      opacity: layerMode === "OFFLINE_VECTOR" ? 0.75 : 0.35,
      fillColor: "#e2ddd8",
      fillOpacity: layerMode === "OFFLINE_VECTOR" ? 0.85 : 0.08,
    }).addTo(group);

    L.polyline(COASTLINE_POLYLINE, {
      color: "#c70b55",
      weight: 2.5,
      opacity: 0.75,
    }).addTo(group);

    const shoreBase = SHORE_WAYPOINTS[0];
    if (showRangeRings) {
      for (const radiusM of [2000, 4000, 6000]) {
        L.circle([shoreBase.lat, shoreBase.lon], {
          radius: radiusM,
          color: "#280016",
          weight: 1.2,
          opacity: 0.32,
          dashArray: "6 6",
          fill: false,
        })
          .bindTooltip(
            `${radiusM / 1000} km LoRa ref (Phase 1 — sea trials pending)`,
            { sticky: true }
          )
          .addTo(group);
      }
    }

    for (const wp of SHORE_WAYPOINTS) {
      const isBase = wp.type === "SHORE_STATION";
      const isHarbour = wp.type === "HARBOUR";

      const icon = L.divIcon({
        className: "",
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: isBase
          ? `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
               <span style="position:absolute;width:22px;height:22px;border-radius:9999px;background:rgba(199,11,85,0.22);"></span>
               <span style="width:12px;height:12px;border-radius:3px;background:#280016;border:2px solid #f9f7f5;display:block;"></span>
             </div>`
          : `<div style="width:16px;height:16px;display:flex;align-items:center;justify-content:center;">
               <span style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:11px solid ${
                 isHarbour ? "#c70b55" : "#4d0f31"
               };filter:drop-shadow(0 1px 2px rgba(255,255,255,0.8));"></span>
             </div>`,
      });

      L.marker([wp.lat, wp.lon], { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4">
            <strong style="color:#c70b55">${wp.id}</strong><br/>
            <strong>${wp.name}</strong><br/>
            <span style="color:#756c6e">${wp.description}</span><br/>
            <code>${wp.lat.toFixed(4)}°N, ${wp.lon.toFixed(4)}°E</code>
          </div>`,
          { className: "sg-leaflet-popup" }
        )
        .addTo(group);
    }
  }, [layerMode, showRangeRings]);

  useEffect(() => {
    const group = dynamicGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (selectedUnit && selectedNearestShore) {
      L.polyline(
        [
          [selectedActiveLat, selectedActiveLon],
          [selectedNearestShore.waypoint.lat, selectedNearestShore.waypoint.lon],
        ],
        {
          color: selectedUnit.alertType !== "NONE" ? "#c70b55" : "#280016",
          weight: 2.2,
          dashArray: "6 5",
          opacity: 0.85,
        }
      )
        .bindTooltip(
          `Bearing to ${selectedNearestShore.waypoint.name}: ${formatDistance(
            selectedNearestShore.haversine.distanceM
          )} @ ${Math.round(selectedNearestShore.bearingDeg)}°`,
          { sticky: true }
        )
        .addTo(group);
    }

    for (const unit of units) {
      const lat = unit.gpsValid ? unit.lat : unit.storedLat;
      const lon = unit.gpsValid ? unit.lon : unit.storedLon;
      const isSelected = unit.id === selectedUnitId;
      const hasAlert = unit.alertType !== "NONE";
      const isStale = !unit.gpsValid;

      const color = hasAlert
        ? unit.alertType === "IMMOBILITY"
          ? "#b45309"
          : "#c70b55"
        : isStale
          ? "#b45309"
          : "#0f766e";

      const badgeText = hasAlert
        ? unit.alertType === "SOS_MANUAL"
          ? "SOS!"
          : unit.alertType === "FALL_DETECTED"
            ? "FALL!"
            : "IMMOB!"
        : isStale
          ? "STORED"
          : "";

      if (showTrails && unit.trail.length > 1) {
        L.polyline(
          unit.trail.map((pt) => [pt.lat, pt.lon] as [number, number]),
          {
            color,
            weight: 2,
            opacity: 0.65,
            dashArray: "4 4",
          }
        ).addTo(group);
      }

      const nearest = findNearestCoastlinePoint(lat, lon, SHORE_WAYPOINTS);

      const markerHtml = `
        <div style="position:relative;display:flex;align-items:center;pointer-events:auto;">
          <div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
            ${
              hasAlert
                ? `<span class="sg-pulse-ring" style="position:absolute;inset:0;border-radius:9999px;border:2px solid ${color};background:${
                    unit.alertType === "IMMOBILITY"
                      ? "rgba(180,83,9,0.25)"
                      : "rgba(199,11,85,0.28)"
                  };"></span>`
                : ""
            }
            ${
              isSelected
                ? `<span style="position:absolute;width:28px;height:28px;border-radius:9999px;border:1.5px dashed #280016;"></span>`
                : ""
            }
            <svg width="20" height="20" viewBox="-12 -12 24 24" style="transform:rotate(${
              unit.headingDeg
            }deg);filter:drop-shadow(0 1px 2px rgba(0,0,0,0.45));">
              <polygon points="0,-10 7,8 0,4 -7,8" fill="${color}" stroke="#f9f7f5" stroke-width="1.5" />
            </svg>
          </div>
          <div style="margin-left:4px;padding:2px 7px;border-radius:999px;background:#280016;border:1px solid ${color};color:#f9f7f5;font-family:MonumentMono,monospace;font-size:10px;font-weight:400;white-space:nowrap;box-shadow:0 2px 8px rgba(40,0,22,0.35);">
            ${unit.id}${badgeText ? ` • <span style="color:#ffc0e7">${badgeText}</span>` : ""}
          </div>
        </div>
      `;

      const icon = L.divIcon({
        className: "",
        iconSize: [148, 30],
        iconAnchor: [15, 15],
        html: markerHtml,
      });

      const marker = L.marker([lat, lon], {
        icon,
        zIndexOffset: hasAlert ? 1000 : isSelected ? 500 : 100,
      });
      marker.on("click", () => {
        onSelectUnit(unit.id);
      });
      marker.bindPopup(
        `<div style="font-size:12px;line-height:1.45;min-width:190px">
          <strong style="color:${color}">${unit.id}</strong> — ${unit.boatName}<br/>
          <span style="color:#756c6e">${unit.fisherman}</span><br/>
          <div>GPS: <strong>${unit.gpsValid ? "CURRENT FIX" : "STORED FALLBACK"}</strong> (${formatRelativeAge(unit.lastFixTs, nowMs)})</div>
          <div>Coords: <code>${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E</code></div>
          <div>Nearest Shore: <strong>${formatDistance(nearest.haversine.distanceM)}</strong> @ ${Math.round(nearest.bearingDeg)}°</div>
          <div>Bat: ${unit.batteryV.toFixed(2)}V (${unit.batteryPct}%) • RSSI: ${unit.rssiDbm} dBm</div>
        </div>`,
        { className: "sg-leaflet-popup" }
      );
      marker.addTo(group);
    }
  }, [
    units,
    selectedUnitId,
    selectedUnit,
    selectedNearestShore,
    selectedActiveLat,
    selectedActiveLon,
    showTrails,
    nowMs,
    onSelectUnit,
  ]);

  const focusSelected = () => {
    const map = mapRef.current;
    if (!map || !selectedUnit) return;
    map.setView([selectedActiveLat, selectedActiveLon], Math.max(map.getZoom(), 13), {
      animate: true,
    });
  };

  const fitFleetBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: [number, number][] = [
      ...units.map(
        (u) =>
          [
            u.gpsValid ? u.lat : u.storedLat,
            u.gpsValid ? u.lon : u.storedLon,
          ] as [number, number]
      ),
      [SHORE_WAYPOINTS[0].lat, SHORE_WAYPOINTS[0].lon],
    ];
    if (pts.length > 0) {
      map.fitBounds(L.latLngBounds(pts), { padding: [45, 45] });
    }
  };

  return (
    <div className="rounded-[24px] border border-border bg-card overflow-hidden flex flex-col">
      {/* Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-background">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-accent-safe animate-pulse" />
          <span className="fw-serif text-lg text-foreground">
            Leaflet / OpenStreetMap Shore Sector
          </span>
          <span className="hidden sm:inline-block fw-mono text-[11px] px-2.5 py-0.5 rounded-full bg-card border border-border text-muted">
            Muttathara – Vizhinjam Coast
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-full border border-border bg-card p-0.5">
            {(
              [
                { id: "OSM_LIGHT", label: "OSM Map" },
                { id: "OSM_DARK", label: "OSM Dark" },
                { id: "OFFLINE_VECTOR", label: "Offline Vector" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayerMode(opt.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] fw-mono transition-colors flex items-center gap-1 ${
                  layerMode === opt.id
                    ? "bg-[#280016] text-white"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.id === "OSM_LIGHT" && <Layers className="w-3 h-3" />}
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowRangeRings((v) => !v)}
            className={`fw-pill h-8 px-3 text-[11px] border ${
              showRangeRings
                ? "bg-[#280016] text-white border-[#280016]"
                : "bg-card text-muted border-border hover:text-foreground"
            }`}
          >
            <Radio className="w-3 h-3" />
            Rings
          </button>

          <button
            type="button"
            onClick={() => setShowTrails((v) => !v)}
            className={`fw-pill h-8 px-3 text-[11px] border ${
              showTrails
                ? "bg-[#280016] text-white border-[#280016]"
                : "bg-card text-muted border-border hover:text-foreground"
            }`}
          >
            Trails
          </button>

          <button
            type="button"
            onClick={focusSelected}
            className="fw-pill h-8 px-3 text-[11px] border border-border bg-card text-foreground hover:bg-[#eee9e5]"
            title="Center map on selected ESP32 node"
          >
            <Crosshair className="w-3 h-3" />
            Center
          </button>

          <button
            type="button"
            onClick={fitFleetBounds}
            className="fw-pill h-8 px-3 text-[11px] border border-border bg-card text-foreground hover:bg-[#eee9e5]"
            title="Fit all nodes and shore base"
          >
            <Maximize2 className="w-3 h-3" />
            Fit
          </button>
        </div>
      </div>

      {/* Leaflet Viewport */}
      <div
        className={`relative w-full h-[460px] md:h-[520px] ${
          layerMode === "OSM_DARK" ? "sg-osm-dark" : ""
        }`}
      >
        <div ref={mapElRef} className="w-full h-full z-10" />

        {tileWarning && layerMode !== "OFFLINE_VECTOR" && (
          <div className="absolute top-3 left-14 z-[450] bg-background/95 border border-accent-tertiary/50 text-accent-tertiary px-3 py-1.5 rounded-full text-xs flex items-center gap-2 shadow-md">
            <span>OSM tiles unreachable — coastline vector overlay active.</span>
            <button
              type="button"
              onClick={() => setLayerMode("OFFLINE_VECTOR")}
              className="underline font-semibold"
            >
              Offline Vector
            </button>
          </div>
        )}

        <div className="absolute bottom-3 left-3 z-[450] pointer-events-none bg-background/92 backdrop-blur border border-border rounded-full px-3.5 py-1.5 text-[11px] flex flex-wrap items-center gap-x-4 gap-y-1 max-w-[92%] shadow-sm">
          <span className="flex items-center gap-1.5 text-foreground">
            <span className="w-2.5 h-2.5 rounded-full bg-accent-safe" />
            Live GPS
          </span>
          <span className="flex items-center gap-1.5 text-foreground">
            <span className="w-2.5 h-2.5 rounded-full bg-accent-tertiary" />
            Stored Fix / Immobility
          </span>
          <span className="flex items-center gap-1.5 text-foreground">
            <span className="w-2.5 h-2.5 rounded-full bg-accent-primary" />
            Manual SOS / Fall
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            <MapPin className="w-3 h-3 text-accent-primary" />
            Rings: Phase 1 ref (sea trials pending)
          </span>
        </div>
      </div>

      {/* Selected Node Telemetry Footer */}
      {selectedUnit && selectedNearestShore && (
        <div className="px-5 py-3.5 border-t border-border bg-background grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">Selected Node</div>
            <div className="font-semibold text-foreground mt-0.5">
              {selectedUnit.id}{" "}
              <span className="text-muted font-normal">({selectedUnit.boatName})</span>
            </div>
          </div>
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">
              Position ({selectedUnit.positionFlag === "CURRENT_FIX" ? "CURRENT" : "STORED"})
            </div>
            <div className="fw-mono text-foreground mt-0.5">
              {selectedActiveLat.toFixed(4)}°N, {selectedActiveLon.toFixed(4)}°E
            </div>
          </div>
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">Nearest Coastline</div>
            <div className="text-accent-primary font-semibold mt-0.5 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5" />
              {formatDistance(selectedNearestShore.haversine.distanceM)} @{" "}
              {Math.round(selectedNearestShore.bearingDeg)}°{" "}
              {formatCompassCardinal(selectedNearestShore.bearingDeg)}
            </div>
          </div>
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">GPS Fix Age</div>
            <div
              className={`font-medium mt-0.5 ${
                selectedUnit.gpsValid ? "text-accent-safe" : "text-accent-tertiary"
              }`}
            >
              {selectedUnit.gpsValid
                ? `Live (${formatRelativeAge(selectedUnit.lastFixTs, nowMs)})`
                : `Stale • Stored ${formatRelativeAge(selectedUnit.lastFixTs, nowMs)}`}
            </div>
          </div>
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">LoRa (SX1278)</div>
            <div className="fw-mono text-foreground mt-0.5">
              {selectedUnit.rssiDbm} dBm / SNR {selectedUnit.snrDb.toFixed(1)} dB
            </div>
          </div>
          <div>
            <div className="fw-mono text-[10px] uppercase text-muted">Battery</div>
            <div className="fw-mono text-foreground mt-0.5">
              {selectedUnit.batteryV.toFixed(2)}V ({selectedUnit.batteryPct}%)
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
