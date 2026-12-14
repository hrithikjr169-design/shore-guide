import { createInitialFleet } from "@/data/coastline";
import type { AlertType, PiStateSnapshot, RescueStatus } from "@/types/telemetry";

export function browserDemoSnapshot(): PiStateSnapshot {
  const now=Date.now();
  return {units:createInitialFleet(now).map(u=>({...u,simulated:true})),alerts:[],serverTimeMs:now,controller:{mode:"DEMO",hostname:"Browser demonstration",platform:"Browser",arch:"—",nodeVersion:"—",uptimeSec:0,totalPacketsRx:0,sseSubscribers:0,lastPacketAt:null,lastSource:"Simulated data only",autoDriftEnabled:false,driftSpeed:1,persistenceEnabled:false}};
}
export function browserDemoCommand(s:PiStateSnapshot, cmd:Record<string,unknown>):PiStateSnapshot {
  const now=Date.now();
  if(cmd.type==="RESET_FLEET")return browserDemoSnapshot();
  let alerts=s.alerts;
  let units=s.units;
  let controller={...s.controller};
  if(cmd.type==="SET_AUTO_DRIFT" && typeof cmd.enabled==="boolean")controller.autoDriftEnabled=cmd.enabled;
  if(cmd.type==="SET_DRIFT_SPEED" && (cmd.speed===1||cmd.speed===2))controller.driftSpeed=cmd.speed;
  if(cmd.type==="DEMO_TICK" && !controller.autoDriftEnabled)return s;
  units=units.map(u=>{
    if(cmd.type!=="DEMO_TICK" && u.id!==cmd.deviceId)return u;
    if(cmd.type==="TRIGGER_ALERT" && ["SOS_MANUAL","BOAT_DAMAGE_SUSPECTED","IMMOBILITY"].includes(String(cmd.alertType))){
      const alertType=cmd.alertType as Exclude<AlertType,"NONE">;
      if(!alerts.some(a=>a.deviceId===u.id&&a.alertType===alertType&&a.status!=="RESCUED"))
        alerts=[{id:u.id+"-"+alertType+"-"+now,deviceId:u.id,boatName:u.boatName,fisherman:u.fisherman,alertType,lat:u.gpsValid?u.lat:u.storedLat,lon:u.gpsValid?u.lon:u.storedLon,positionFlag:u.positionFlag,timestamp:now,rssiDbm:u.rssiDbm,status:"ACTIVE",source:"Browser simulation"},...alerts];
      return {...u,alertType};
    }
    if(cmd.type==="CLEAR_DEVICE_ALERT"){alerts=alerts.map(a=>a.deviceId===u.id?{...a,status:"RESCUED" as const}:a);return {...u,alertType:"NONE"};}
    if(cmd.type==="TOGGLE_GPS_LOSS")return {...u,gpsValid:!u.gpsValid,positionFlag:u.gpsValid?"STORED_LAST_KNOWN":"CURRENT_FIX",lastFixTs:u.gpsValid?u.lastFixTs:now};
    if((cmd.type==="STEP_GPS_DRIFT" || cmd.type==="DEMO_TICK") && u.gpsValid){
      const angle=u.headingDeg*Math.PI/180, step=0.00015*controller.driftSpeed;
      const lat=u.lat+Math.cos(angle)*step,lon=u.lon+Math.sin(angle)*step;
      return {...u,lat,lon,storedLat:lat,storedLon:lon,lastPacketTs:now,lastFixTs:now,trail:[...u.trail.slice(-19),{lat,lon,ts:now}]};
    }
    return u;
  });
  return {...s,units,alerts,controller,serverTimeMs:now};
}
export function browserDemoAlert(s:PiStateSnapshot,id:string,status:RescueStatus,note?:string):PiStateSnapshot {
  const alerts=s.alerts.map(a=>a.id===id?{...a,status,operatorNote:note??a.operatorNote,acknowledgedAt:Date.now()}:a);
  const units=s.units.map(u=>({...u,alertType:alerts.find(a=>a.deviceId===u.id&&a.status!=="RESCUED")?.alertType??"NONE" as const}));
  return {...s,alerts,units,serverTimeMs:Date.now()};
}
