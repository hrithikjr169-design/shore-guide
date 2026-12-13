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
import { SHORE_WAYPOINTS, COASTLINE_POLYLINE } from "@/data/coastline";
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

type MapLayerMode = "OSM_DARK" | "OSM_LIGHT";

const DEFAULT_CENTER: [number, number] = [8.438, 76.922];
const DEFAULT_ZOOM = 12;
const escapeHtml = (value: string) => value.replace(/[&<>"\x27]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","\x27":"&#39;"}[c] ?? c));

export default function LeafletShoreMapInner({
  units,
  selectedUnitId,
  onSelectUnit,
  nowMs,
}: LeafletShoreMapInnerProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const staticOverlayGroupRef = useRef<L.LayerGroup | null>(null);
  const dynamicGroupRef = useRef<L.LayerGroup | null>(null);
  const markerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string,{marker:L.Marker;html:string}>());
  const [follow, setFollow] = useState(false);
  const [offline,setOffline]=useState(false);
  const tilesRef=useRef<L.TileLayer|null>(null);
  const coastRef=useRef<L.Polyline|null>(null);

  const [layerMode, setLayerMode] = useState<MapLayerMode>("OSM_DARK");
  const [showRangeRings, setShowRangeRings] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  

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
    if (!selectedUnit || selectedUnit.positionFlag === "NO_FIX") return null;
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
      minZoom: 3,
      maxZoom: 16,
    });

    map.attributionControl.setPrefix("Shore Guide · not for navigation");
    const tiles=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map);
    tilesRef.current=tiles;
    tiles.on("tileerror",()=>setOffline(true));
    coastRef.current=L.polyline(COASTLINE_POLYLINE,{color:"#1591ac",weight:3,dashArray:"6 4",interactive:false});
    const coordinateControl = new L.Control({position:"bottomright"});
    coordinateControl.onAdd = () => {
      const el = L.DomUtil.create("div","marine-coordinates");
      const update = () => {const p=map.getCenter();el.textContent="Map center · "+p.lat.toFixed(5)+"°, "+p.lng.toFixed(5)+"°";};
      map.on("move",update);update();return el;
    };
    coordinateControl.addTo(map);
    const staticGroup = L.layerGroup().addTo(map);
    const dynamicGroup = L.layerGroup().addTo(map);
    markerGroupRef.current = L.layerGroup().addTo(map);
    map.on("dragstart", () => setFollow(false));

    mapRef.current = map;
    staticOverlayGroupRef.current = staticGroup;
    dynamicGroupRef.current = dynamicGroup;

    return () => {
      map.remove();
      mapRef.current = null;

      staticOverlayGroupRef.current = null;
      dynamicGroupRef.current = null;
      markerGroupRef.current = null;
      tilesRef.current=null;coastRef.current=null;
      markersRef.current.clear();
    };
  }, []);

  useEffect(()=>{const map=mapRef.current,tiles=tilesRef.current,coast=coastRef.current;if(!map||!tiles||!coast)return;if(offline){map.removeLayer(tiles);coast.addTo(map);}else{map.removeLayer(coast);tiles.addTo(map);}},[offline]);

  useEffect(() => {
    const group = staticOverlayGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const shoreBase = SHORE_WAYPOINTS[0];
    if (showRangeRings) {
      for (const radiusM of [2000, 4000, 6000]) {
        L.circle([shoreBase.lat, shoreBase.lon], {
          radius: radiusM,
          color: "#22b8cf",
          weight: 1,
          opacity: 0.65,
          dashArray: "3 7",
          fill: false,
        })
          .bindTooltip(
            `${radiusM / 1000} km distance reference (not radio coverage)`,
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

    if (selectedUnit && selectedUnit.positionFlag !== "NO_FIX" && selectedNearestShore) {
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

    const markerGroup = markerGroupRef.current;
    if (!markerGroup) return;
    const visible = new Set(units.filter(u => u.positionFlag !== "NO_FIX").map(u => u.id));
    for (const [id, entry] of markersRef.current) if (!visible.has(id)) {markerGroup.removeLayer(entry.marker); markersRef.current.delete(id);}
    for (const unit of units) {
      if (unit.positionFlag === "NO_FIX") continue;
      const lat = unit.gpsValid ? unit.lat : unit.storedLat;
      const lon = unit.gpsValid ? unit.lon : unit.storedLon;
      const isSelected = unit.id === selectedUnit?.id;
      const hasAlert = unit.alertType !== "NONE";
      const isStale = !unit.gpsValid;

      const color = hasAlert
        ? unit.alertType === "IMMOBILITY"
          ? "#f59e0b"
          : "#ea2845"
        : isStale
          ? "#f59e0b"
          : "#0899cf";

      const badgeText = hasAlert
        ? unit.alertType === "SOS_MANUAL"
          ? "SOS!"
          : unit.alertType === "BOAT_DAMAGE_SUSPECTED"
            ? "DAMAGE!"
            : "IMMOB!"
        : isStale
          ? "STORED"
          : "";

      if (showTrails && unit.trail.length > 1) {
        L.polyline(unit.trail.map((pt) => [pt.lat, pt.lon] as [number, number]), {color,weight:7,opacity:0.14,interactive:false}).addTo(group);
        L.polyline(
          unit.trail.map((pt) => [pt.lat, pt.lon] as [number, number]),
          {
            color,
            weight: 2.5,
            opacity: 0.6,
            
          }
        ).addTo(group);
      }

      const nearest = findNearestCoastlinePoint(lat, lon, SHORE_WAYPOINTS);

      const safeId = unit.id.replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c] ?? c));
      const markerHtml = `<div class="marine-marker ${isSelected?"selected":""}" style="--marker:${color}"><div class="marine-pin">${hasAlert?'<span class="sg-pulse-ring marine-pulse"></span>':""}<svg width="20" height="20" viewBox="-12 -12 24 24" style="transform:rotate(${unit.courseReported !== false && Number.isFinite(unit.headingDeg)?unit.headingDeg:0}deg)">${unit.courseReported === false || isStale ? '<circle r="5" fill="currentColor" style="color:var(--marker)"/>' : '<path d="M0 -10 L7 8 L0 4 L-7 8 Z" fill="white"/>'}</svg></div><div class="marine-marker-label">${safeId}${badgeText?" · "+badgeText:""}</div></div>`;
      const icon = L.divIcon({
        className: "",
        iconSize: [148, 38],
        iconAnchor: [19, 19],
        html: markerHtml,
      });

      let entry = markersRef.current.get(unit.id);
      if (!entry) {
        const marker = L.marker([lat,lon], {icon});
        marker.on("click", () => onSelectUnit(unit.id));
        marker.addTo(markerGroup);
        entry = {marker, html:markerHtml};
        markersRef.current.set(unit.id,entry);
      }
      const marker = entry.marker;
      marker.setLatLng([lat,lon]).setZIndexOffset(hasAlert?1000:isSelected?500:100);
      if (entry.html !== markerHtml) {marker.setIcon(icon);entry.html=markerHtml;}
      const popup =
        `<div style="font-size:12px;line-height:1.45;min-width:190px">
          <strong style="color:${color}">${escapeHtml(unit.id)}</strong> — ${escapeHtml(unit.boatName)}<br/>
          <span style="color:#a3a3a3">${escapeHtml(unit.fisherman)}</span><br/>
          <div>GPS: <strong>${unit.gpsValid ? "CURRENT FIX" : "STORED FALLBACK"}</strong> (${unit.lastFixTs?new Date(unit.lastFixTs).toISOString():"Unknown fix time"})</div>
          <div>Coords: <code>${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E</code></div>
          <div>Nearest Shore: <strong>${formatDistance(nearest.haversine.distanceM)}</strong> @ ${Math.round(nearest.bearingDeg)}°</div>
          <div>Bat: ${unit.batteryReported===false?"Unavailable":unit.batteryV.toFixed(2)+"V ("+unit.batteryPct+"%)"} • RSSI: ${unit.rssiDbm} dBm</div>
        </div>`;
      if (marker.getPopup()) marker.setPopupContent(popup); else marker.bindPopup(popup,{className:"sg-leaflet-popup"});
    }
  }, [
    units,
    selectedUnitId,
    selectedUnit,
    selectedNearestShore,
    selectedActiveLat,
    selectedActiveLon,
    showTrails,
    onSelectUnit,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (follow && map && selectedUnit?.gpsValid && !map.getCenter().equals([selectedActiveLat,selectedActiveLon])) map.panTo([selectedActiveLat,selectedActiveLon],{animate:true,duration:0.35});
  }, [follow, selectedUnit?.gpsValid, selectedActiveLat, selectedActiveLon]);

  const focusSelected = () => {
    const map = mapRef.current;
    if (!map || !selectedUnit || selectedUnit.positionFlag === "NO_FIX") return;
    map.setView([selectedActiveLat, selectedActiveLon], Math.max(map.getZoom(), 13), {
      animate: true,
    });
  };

  const fitFleetBounds = () => {
    setFollow(false);
    const map = mapRef.current;
    if (!map) return;
    const pts: [number, number][] = [
      ...units.filter(u=>u.positionFlag !== "NO_FIX").map(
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
    <section className="marine-map vision-map">
      <header className="marine-map-header"><div><p>MARITIME COMMAND / 01</p><h2>Ocean intelligence</h2><span>Muttathara – Vizhinjam · Geographic tracking</span></div><button onClick={fitFleetBounds} title="Fit fleet"><Maximize2 size={17}/> Fit fleet</button></header>
      <div className={`marine-viewport ${layerMode==="OSM_DARK"?"sg-osm-dark":""}`}>
        <div ref={mapElRef} className="w-full h-full z-10"/>
        <div className="vision-hud"><span className="vision-hud-dot"/> FLEET TELEMETRY <strong>{units.filter(u=>u.positionFlag==="CURRENT_FIX").length}/{units.length} GPS FIX</strong><small>{units.filter(u=>u.alertType!=="NONE").length} reported alerts · prototype</small></div><div className="marine-tools"><div className="marine-segment">{([{id:"OSM_LIGHT",label:"Vision"},{id:"OSM_DARK",label:"Command"}] as const).map(opt=><button key={opt.id} aria-pressed={layerMode===opt.id} onClick={()=>setLayerMode(opt.id)}>{opt.label}</button>)}</div><button aria-label="Center selected vessel" onClick={focusSelected}><Crosshair size={19}/></button><button aria-pressed={offline} onClick={()=>setOffline(v=>!v)}>Offline</button><button aria-pressed={follow} disabled={!selectedUnit?.gpsValid} onClick={()=>setFollow(v=>!v)}>Follow</button><button aria-pressed={showRangeRings} onClick={()=>setShowRangeRings(v=>!v)}><Radio size={17}/> Radar</button><button aria-pressed={showTrails} onClick={()=>setShowTrails(v=>!v)}>Trails</button></div>
        
        {offline&&<div className="marine-warning">Offline schematic · approximate coast only · not for navigation</div>}<div className="marine-legend"><span><i style={{background:"#0071e3"}}/> GPS fix</span><span><i style={{background:"#f59e0b"}}/> Stored / immobility</span><span><i style={{background:"#ea2845"}}/> Emergency</span></div>
      </div>
      {selectedUnit && <div className="marine-inspector"><div><small>SELECTED VESSEL</small><strong>{selectedUnit.boatName}</strong><span>{selectedUnit.id}</span></div><div><small>POSITION · {selectedUnit.positionFlag}</small><strong>{selectedUnit.positionFlag === "NO_FIX" ? "No GPS fix" : selectedActiveLat.toFixed(5)+"° N, "+selectedActiveLon.toFixed(5)+"° E"}</strong><span>{selectedUnit.lastFixTs ? formatRelativeAge(selectedUnit.lastFixTs,nowMs) : "Fix time unknown"}</span></div><div><small>NEAREST SHORE</small><strong>{selectedNearestShore?formatDistance(selectedNearestShore.haversine.distanceM):"Unavailable"}</strong><span>{selectedNearestShore?Math.round(selectedNearestShore.bearingDeg)+"° "+formatCompassCardinal(selectedNearestShore.bearingDeg):"No GPS fix"}</span></div><div><small>BATTERY</small><strong>{selectedUnit.batteryReported===false?"Unavailable":selectedUnit.batteryPct+"%"}</strong><span>{selectedUnit.rssiDbm} dBm signal</span></div></div>}
      {selectedUnit && <div className="marine-inspector"><div><small>GPS SATELLITES</small><strong>{selectedUnit.satellites ?? "—"}</strong><span>Reported count</span></div><div><small>HDOP</small><strong>{selectedUnit.hdop?.toFixed(1) ?? "—"}</strong><span>Geometry, not accuracy in metres</span></div><div><small>SPEED OVER GROUND</small><strong>{selectedUnit.gpsValid && selectedUnit.speedReported !== false ? selectedUnit.speedKnots.toFixed(1)+" kn" : "—"}</strong></div><div><small>COURSE OVER GROUND</small><strong>{selectedUnit.gpsValid && selectedUnit.courseReported !== false ? Math.round(selectedUnit.headingDeg)+"°" : "—"}</strong><span>Not compass heading</span></div></div>}
      {showRangeRings && <p className="marine-note">Radar rings show geographic reference distances only, not verified radio coverage.</p>}
    </section>
  );
}
