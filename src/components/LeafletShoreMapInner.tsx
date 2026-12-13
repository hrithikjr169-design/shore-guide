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

type MapLayerMode = "OSM_DARK" | "OSM_LIGHT" | "OFFLINE_VECTOR";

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
  const [showRangeRings, setShowRangeRings] = useState(false);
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
        layerMode === "OSM_DARK"
          ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
        {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
          subdomains: "abcd",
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
      color: "#4285a8",
      weight: 1.5,
      opacity: layerMode === "OFFLINE_VECTOR" ? 0.75 : 0.4,
      fillColor: "#d9e5d8",
      fillOpacity: layerMode === "OFFLINE_VECTOR" ? 0.9 : 0,
    }).addTo(group);

    L.polyline(COASTLINE_POLYLINE, {
      color: "#4285a8",
      weight: 1.5,
      opacity: 0.8,
    }).addTo(group);

    const shoreBase = SHORE_WAYPOINTS[0];
    if (showRangeRings) {
      for (const radiusM of [2000, 4000, 6000]) {
        L.circle([shoreBase.lat, shoreBase.lon], {
          radius: radiusM,
          color: "#4285a8",
          weight: 1,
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
               <span style="position:absolute;width:22px;height:22px;border-radius:9999px;background:rgba(234,40,69,0.28);"></span>
               <span style="width:12px;height:12px;border-radius:3px;background:#ffffff;border:2px solid #ea2845;display:block;"></span>
             </div>`
          : `<div style="width:16px;height:16px;display:flex;align-items:center;justify-content:center;">
               <span style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:11px solid ${
                 isHarbour ? "#ea2845" : "#a3a3a3"
               };filter:drop-shadow(0 0 2px #050303);"></span>
             </div>`,
      });

      L.marker([wp.lat, wp.lon], { icon })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4">
            <strong style="color:#ea2845">${wp.id}</strong><br/>
            <strong>${wp.name}</strong><br/>
            <span style="color:#a3a3a3">${wp.description}</span><br/>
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
          color: selectedUnit.alertType !== "NONE" ? "#ea2845" : "#22c55e",
          weight: 2,
          dashArray: "6 5",
          opacity: 0.88,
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
          ? "#f59e0b"
          : "#ea2845"
        : isStale
          ? "#f59e0b"
          : "#0071e3";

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
            weight: 1.8,
            opacity: 0.6,
            dashArray: "4 4",
          }
        ).addTo(group);
      }

      const nearest = findNearestCoastlinePoint(lat, lon, SHORE_WAYPOINTS);

      const safeId = unit.id.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] ?? c));
      const markerHtml = `<div class="marine-marker ${isSelected?"selected":""}" style="--marker:${color}"><div class="marine-pin">${hasAlert?'<span class="sg-pulse-ring marine-pulse"></span>':""}<svg width="20" height="20" viewBox="-12 -12 24 24" style="transform:rotate(${Number.isFinite(unit.headingDeg)?unit.headingDeg:0}deg)"><path d="M0 -10 L7 8 L0 4 L-7 8 Z" fill="white"/></svg></div><div class="marine-marker-label">${safeId}${badgeText?" · "+badgeText:""}</div></div>`;
      const icon = L.divIcon({
        className: "",
        iconSize: [148, 38],
        iconAnchor: [19, 19],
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
          <span style="color:#a3a3a3">${unit.fisherman}</span><br/>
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
    <section className="marine-map">
      <header className="marine-map-header"><div><p>COASTAL MONITOR</p><h2>Fleet map</h2><span>Muttathara – Vizhinjam</span></div><button onClick={fitFleetBounds} title="Fit fleet"><Maximize2 size={17}/> Fit fleet</button></header>
      <div className={`marine-viewport ${layerMode==="OSM_DARK"?"sg-osm-dark":""}`}>
        <div ref={mapElRef} className="w-full h-full z-10"/>
        <div className="marine-tools"><div className="marine-segment">{([{id:"OSM_LIGHT",label:"Light"},{id:"OSM_DARK",label:"Dark"},{id:"OFFLINE_VECTOR",label:"Offline"}] as const).map(opt=><button key={opt.id} aria-pressed={layerMode===opt.id} onClick={()=>setLayerMode(opt.id)}>{opt.label}</button>)}</div><button aria-label="Center selected vessel" onClick={focusSelected}><Crosshair size={19}/></button><button aria-pressed={showRangeRings} onClick={()=>setShowRangeRings(v=>!v)}><Radio size={17}/> Range</button><button aria-pressed={showTrails} onClick={()=>setShowTrails(v=>!v)}>Trails</button></div>
        {tileWarning && layerMode!=="OFFLINE_VECTOR" && <button className="marine-warning" onClick={()=>setLayerMode("OFFLINE_VECTOR")}>Map tiles unavailable · Switch to offline</button>}
        <div className="marine-legend"><span><i style={{background:"#0071e3"}}/> GPS fix</span><span><i style={{background:"#f59e0b"}}/> Stored / immobility</span><span><i style={{background:"#ea2845"}}/> Emergency</span></div>
      </div>
      {selectedUnit && selectedNearestShore && <div className="marine-inspector"><div><small>SELECTED VESSEL</small><strong>{selectedUnit.boatName}</strong><span>{selectedUnit.id}</span></div><div><small>POSITION · {selectedUnit.positionFlag}</small><strong>{selectedActiveLat.toFixed(4)}°, {selectedActiveLon.toFixed(4)}°</strong><span>{formatRelativeAge(selectedUnit.lastFixTs,nowMs)}</span></div><div><small>NEAREST SHORE</small><strong>{formatDistance(selectedNearestShore.haversine.distanceM)}</strong><span>{Math.round(selectedNearestShore.bearingDeg)}° {formatCompassCardinal(selectedNearestShore.bearingDeg)}</span></div><div><small>BATTERY</small><strong>{selectedUnit.batteryPct}%</strong><span>{selectedUnit.rssiDbm} dBm signal</span></div></div>}
      {showRangeRings && <p className="marine-note">Range rings are reference distances only; sea trials pending.</p>}
    </section>
  );
}
