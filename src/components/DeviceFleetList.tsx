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
  return <section className="marine-fleet"><header><p>CONNECTED DEVICES</p><h2>Fleet <span>{units.length}</span></h2></header><div className="marine-fleet-list">{units.map(unit=>{const nearest=findNearestCoastlinePoint(unit.gpsValid?unit.lat:unit.storedLat,unit.gpsValid?unit.lon:unit.storedLon,SHORE_WAYPOINTS);return <button key={unit.id} aria-pressed={unit.id===selectedUnitId} onClick={()=>onSelectUnit(unit.id)} className="marine-vessel"><div className="marine-vessel-top"><div className="marine-vessel-icon"><Compass size={22}/></div><div><strong>{unit.boatName}</strong><small>{unit.id} · {unit.fisherman}</small></div></div><span className={`marine-status ${unit.alertType!=="NONE"?"danger":unit.gpsValid?"good":"stale"}`}>{unit.alertType!=="NONE"?unit.alertType.replaceAll("_"," "):unit.positionFlag}</span><div className="marine-vessel-metrics"><div><small>Battery</small><strong>{unit.batteryReported===false?"Unavailable":unit.batteryPct+"%"}</strong>{unit.batteryReported!==false&&<div className="marine-battery"><i style={{width:Math.max(0,Math.min(100,unit.batteryPct))+"%"}}/></div>}</div><div><small>Signal</small><strong>{unit.rssiDbm} <small>dBm</small></strong></div><div><small>Shore distance</small><strong>{unit.positionFlag==="NO_FIX"?"Unavailable":formatDistance(nearest.haversine.distanceM)}</strong></div></div><small>Last fix · {unit.lastFixTs ? formatRelativeAge(unit.lastFixTs,nowMs) : "Unknown"} · Packet {formatRelativeAge(unit.lastPacketTs,nowMs)}</small></button>})}</div></section>;
}
