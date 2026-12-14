"use client";

import { browserDemoSnapshot, browserDemoCommand, browserDemoAlert } from "@/lib/browserDemo";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Compass,
  Copy,
  Cpu,
  Info,
  Map as MapIcon,
  Radio,
  Satellite,
  Server,
  ShieldAlert,
  Siren,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MaritimeSafety } from "@/components/MaritimeSafety";
import { AlertFeed } from "@/components/AlertFeed";
import { DeviceFleetList } from "@/components/DeviceFleetList";
import { EmergencyAlertModal } from "@/components/EmergencyAlertModal";
import { HardwareSpecsView } from "@/components/HardwareSpecsView";
import { NavigationSimulator } from "@/components/NavigationSimulator";
import { NestAuroraBackground } from "@/components/NestAuroraBackground";
import { NestFieldCanvas } from "@/components/NestFieldCanvas";
import { ProjectOverviewView } from "@/components/ProjectOverviewView";
import { ShoreMap } from "@/components/ShoreMap";
import { SimulationControlPanel } from "@/components/SimulationControlPanel";
import { PROJECT_METADATA } from "@/data/project";
import { playEmergencyTone } from "@/lib/alarmSound";
import type {
  AlertEvent,
  AlertType,
  FishermanUnit,
  IncomingTelemetryPacket,
  PiControllerStatus,
  PiStateSnapshot,
  RescueStatus,
  TelemetrySourceMode,
} from "@/types/telemetry";

type ActiveTab = "SAFETY" | "MAP" | "SIMULATOR" | "HARDWARE" | "OVERVIEW";

const SSR_BASELINE_TS = 1791900000000;

export function ShoreGuideApp({access="station"}:{access?:"guest"|"operator"|"station"}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const saved = localStorage.getItem("shore-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    else if (window.matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
  }, []);
  const [activeTab, setActiveTab] = useState<ActiveTab>("MAP");
  const [reportedUnits, setUnits] = useState<FishermanUnit[]>([]);
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [controllerStatus, setControllerStatus] =
    useState<PiControllerStatus | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [browserDemo,setBrowserDemo]=useState(access==="guest");
  const browserDemoRef=useRef<PiStateSnapshot|null>(null);

  const [selectedUnitId, setSelectedUnitId] = useState<string>("SG-NODE-01");
  const [sourceMode, setSourceMode] =
    useState<TelemetrySourceMode>("PI_BACKEND");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(SSR_BASELINE_TS);
  const units: FishermanUnit[] = React.useMemo(() => controllerStatus?.mode === "LIVE" ? reportedUnits.map(u => u.gpsValid && Math.floor(nowMs/5000)*5000 - u.lastFixTs > 60000 ? {...u, gpsValid:false, positionFlag:"STORED_LAST_KNOWN"} : u) : reportedUnits, [reportedUnits, controllerStatus?.mode, Math.floor(nowMs/5000)]);
  const [modalAlertId, setModalAlertId] = useState<string | null>(null);
  const [showHero, setShowHero] = useState<boolean>(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState<boolean>(false);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [navGlow, setNavGlow] = useState<{ x: number; y: number }>({
    x: -999,
    y: 0,
  });
  const [spotlightPos, setSpotlightPos] = useState<{ x: number; y: number }>({
    x: 50,
    y: 50,
  });

  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef<boolean>(true);
  soundEnabledRef.current = soundEnabled;

  const applySnapshot = useCallback(
    (snap: PiStateSnapshot, notifyNewAlerts: boolean) => {
      setUnits(snap.units);
      setAlerts(snap.alerts);
      setControllerStatus(snap.controller);

      if (notifyNewAlerts) {
        const latestNewActive = snap.alerts.find(
          (a) => a.status === "ACTIVE" && !seenAlertIdsRef.current.has(a.id)
        );
        if (latestNewActive) {
          if (soundEnabledRef.current) {
            playEmergencyTone(latestNewActive.alertType);
          }
          setModalAlertId(latestNewActive.id);
        }
      }

      for (const a of snap.alerts) {
        seenAlertIdsRef.current.add(a.id);
      }
    },
    []
  );

  useEffect(() => {
    setNowMs(Date.now());
    const clock = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    if(access==="guest"){
      browserDemoRef.current=browserDemoSnapshot();setBrowserDemo(true);applySnapshot(browserDemoRef.current,false);
      return ()=>window.clearInterval(clock);
    }
    let es: EventSource | null = null;
    let initialLoaded = false;
    let latestSnapshot = 0;
    let disposed = false;
    const accept = (snap: PiStateSnapshot) => {
      if (disposed || browserDemoRef.current || !Array.isArray(snap.units) || snap.serverTimeMs < latestSnapshot) return;
      latestSnapshot = snap.serverTimeMs;
      applySnapshot(snap, initialLoaded);
      initialLoaded = true;
    };

    const readState=async()=>{
      const res=await fetch("/api/state",{cache:"no-store"});
      if(res.status===401 && !disposed && access==="operator"){es?.close();window.location.replace("/login");return null;}
      return res.ok ? res.json() : null;
    };
    readState()
      .then((data: (PiStateSnapshot & { ok?: boolean }) | null) => {
        if (data && Array.isArray(data.units)) {
          accept(data);
        }
      })
      .catch(() => undefined);

    if (typeof EventSource !== "undefined") {
      es = new EventSource("/api/stream");
      es.addEventListener("open", () => {
        setSseConnected(true);
      });
      es.addEventListener("snapshot", (ev) => {
        try {
          const snap = JSON.parse((ev as MessageEvent).data) as PiStateSnapshot;
          accept(snap);
          setSseConnected(true);
        } catch {
          // ignore malformed SSE payload
        }
      });
      es.addEventListener("error", () => {
        setSseConnected(false);
      });
    }

    const fallback = window.setInterval(() => { if(browserDemoRef.current)return;void readState().then(s => { if(s) accept(s); }).catch(() => undefined); }, 10000);
    return () => {
      disposed = true;
      window.clearInterval(fallback);
      window.clearInterval(clock);
      es?.close();
    };
  }, [applySnapshot,access]);

  useEffect(()=>{if(!browserDemo)return;const t=window.setInterval(()=>{const prev=browserDemoRef.current;if(!prev||!prev.controller.autoDriftEnabled)return;const next=browserDemoCommand(prev,{type:"DEMO_TICK"});browserDemoRef.current=next;applySnapshot(next,true);},3000);return()=>window.clearInterval(t);},[browserDemo,applySnapshot]);
  const sendSimCommand = async (payload: Record<string, unknown>) => {
    if(browserDemoRef.current){const next=browserDemoCommand(browserDemoRef.current,payload);browserDemoRef.current=next;applySnapshot(next,true);return;}
    try {
      const res = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { snapshot?: PiStateSnapshot };
        if (data.snapshot) {
          applySnapshot(data.snapshot, true);
        }
      }
    } catch {
      // ignore transient network errors
    }
  };

  const handleIngestPacket = useCallback(
    async (packet: IncomingTelemetryPacket) => {
      if(browserDemoRef.current){window.alert("Browser demo only. Connect your Raspberry Pi station for actual telemetry.");return;}
      try {
        const res = await fetch("/api/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(packet),
        });
        if (res.ok) {
          const data = (await res.json()) as { snapshot?: PiStateSnapshot };
          if (data.snapshot) {
            applySnapshot(data.snapshot, true);
            setSelectedUnitId(packet.id);
          }
        }
      } catch {
        // ignore
      }
    },
    [applySnapshot]
  );

  const handleUpdateAlertStatus = async (
    alertId: string,
    status: RescueStatus,
    operatorNote?: string
  ) => {
    if(browserDemoRef.current){const next=browserDemoAlert(browserDemoRef.current,alertId,status,operatorNote);browserDemoRef.current=next;applySnapshot(next,false);setModalAlertId(null);return;}
    const token = controllerStatus?.mode === "LIVE" ? window.prompt("Enter shore station operator token") : "";
    if (controllerStatus?.mode === "LIVE" && !token) return;
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? {Authorization:"Bearer "+token}: {}) },
        body: JSON.stringify({ alertId, status, operatorNote }),
      });
      if (res.ok) {
        const data = (await res.json()) as { snapshot?: PiStateSnapshot };
        if (data.snapshot) {
          applySnapshot(data.snapshot, false);
        }
      } else {window.alert("Alert update failed. Check operator authorization and station storage."); return;}
    } catch {
      window.alert("Station unavailable. Alert was not confirmed."); return;
    }
    if (modalAlertId === alertId && status !== "ACTIVE") {
      setModalAlertId(null);
    }
  };

  const [exitBusy,setExitBusy]=useState(false);
  const [exitError,setExitError]=useState("");
  async function exitWorkspace(){
    if(access!=="operator"){window.location.assign("/login");return;}
    setExitBusy(true);setExitError("");
    try{const r=await fetch("/api/auth/session",{method:"DELETE",credentials:"same-origin",cache:"no-store"});if(!r.ok)throw Error();window.location.assign("/login");}catch{setExitError("Sign-out failed. Please try again.");setExitBusy(false);}
  }
  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status !== "RESCUED"),
    [alerts]
  );

  const modalAlert = useMemo(
    () =>
      modalAlertId
        ? alerts.find((a) => a.id === modalAlertId && a.status !== "RESCUED") ?? null
        : null,
    [alerts, modalAlertId]
  );

  const liveGpsCount = units.filter((u) => u.gpsValid).length;
  const storedGpsCount = units.length - liveGpsCount;

  const scrollToWorkspace = () => {
    setActiveTab("MAP");
    const el = document.getElementById("shore-live-workspace");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCopyCommand = () => {
    const cmd = "python3 scripts/pi_lora_bridge.py --port /dev/ttyUSB0 --baud 115200";
    void navigator.clipboard?.writeText(cmd);
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div data-shore-theme={theme} className="premium-shore min-h-screen flex flex-col">
      {/* Priority Emergency Alert Modal */}
      <EmergencyAlertModal
        alert={modalAlert}
        nowMs={nowMs}
        onAcknowledge={(id, status, note) => {
          void handleUpdateAlertStatus(id, status, note);
        }}
        onFocusMap={(deviceId) => {
          setSelectedUnitId(deviceId);
          setActiveTab("MAP");
        }}
        onDismiss={() => setModalAlertId(null)}
      />

      {controllerStatus?.mode==="LIVE" && (!controllerStatus.persistenceEnabled || (controllerStatus.diskFreeBytes!==undefined && controllerStatus.diskFreeBytes<536870912)) && <div role="alert" className="bg-amber-700 text-white p-3">Station storage not confirmed or low disk space. Check Raspberry Pi immediately.</div>}
      {/* Persistent Active Distress Banner */}
      {activeAlerts.length > 0 && (
        <div className="bg-[#ea2845] text-white px-4 py-2.5 border-b border-white/20 sticky top-0 z-50">
          <div className="max-w-[1340px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5">
              <Siren className="w-4 h-4 animate-bounce shrink-0" />
              <span className="nest-mono font-bold">
                {controllerStatus?.mode==="LIVE"?"ACTIVE EMERGENCY":"SIMULATED EMERGENCY"} ({activeAlerts.length}):
              </span>
              <span className="font-medium">
                {activeAlerts[0].deviceId} ({activeAlerts[0].boatName}) —{" "}
                {activeAlerts[0].alertType.replace("_", " ")} @{" "}
                <span className="nest-mono">
                  {activeAlerts[0].positionFlag === "NO_FIX" ? "No GPS fix" : `${activeAlerts[0].lat.toFixed(4)}°N, ${activeAlerts[0].lon.toFixed(4)}°E`}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalAlertId(activeAlerts[0].id)}
                className="nest-btn nest-btn-light px-3 py-1 text-xs"
              >
                Open Alert Modal
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedUnitId(activeAlerts[0].deviceId);
                  setActiveTab("MAP");
                }}
                className="nest-btn nest-btn-dark px-3 py-1 text-xs"
              >
                Focus Map →
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="apple-top"><a href="/" className="apple-brand"><Radio size={23}/> Shore Guide</a><span className="apple-preview">{browserDemo ? "Browser demo · Simulated data only" : controllerStatus?.mode === "LIVE" ? "Live shore station" : controllerStatus?.mode === "DEMO" ? (access==="operator"?"Operator demo · Simulated data":"Demo · Simulated data") : "Connecting to station"}</span><button className="premium-theme-toggle" onClick={()=>{const next=theme==="light"?"dark":"light";setTheme(next);localStorage.setItem("shore-theme",next);}}>{theme==="light"?"☾ Dark":"☀ Light"}</button></header>
      {access!=="station"&&<div className="flex items-center justify-between gap-3 px-4 py-2 text-xs bg-slate-900 text-slate-100"><span>{access==="guest"?"Guest session · No live data or server writes":"Operator session · Cloud research demo, not live monitoring"}</span><button type="button" className="rounded-lg border border-slate-500 px-3 py-1.5" onClick={()=>void exitWorkspace()} disabled={exitBusy}>{access==="guest"?"Operator sign in":exitBusy?"Signing out…":"Sign out"}</button>{exitError&&<span role="alert">{exitError}</span>}</div>}
      <div className="apple-layout">
      <aside className="apple-sidebar"><div className="apple-side-label">WORKSPACE</div>{([{id:"MAP",label:"Fleet monitor",icon:MapIcon},{id:"SAFETY",label:"Safety intelligence",icon:ShieldAlert},{id:"SIMULATOR",label:"Navigation",icon:Compass},{id:"HARDWARE",label:"Hardware",icon:Cpu},{id:"OVERVIEW",label:"About project",icon:Info}] as const).map(tab=><button key={tab.id} aria-current={activeTab===tab.id?"page":undefined} onClick={()=>setActiveTab(tab.id)}><tab.icon size={19}/>{tab.label}</button>)}<div className="apple-side-label">PREFERENCES</div><button onClick={()=>setSoundEnabled(v=>!v)}>{soundEnabled?<Volume2 size={19}/>:<VolumeX size={19}/>} {soundEnabled?"Audio enabled":"Audio muted"}</button><a href="/">Product overview</a></aside>
      {/* Main Content Workspace */}
      <main
        id="shore-live-workspace"
        className="apple-workspace min-w-0 space-y-6"
      >
        <header className="premium-heading"><p>SHORE OPERATIONS / PROTOTYPE</p><h1>{activeTab === "SAFETY" ? "Safety intelligence" : activeTab === "MAP" ? "Fleet overview" : activeTab === "SIMULATOR" ? "Navigation simulator" : activeTab === "HARDWARE" ? "Hardware reference" : "Project overview"}</h1><p>Coastal safety · Muttathara to Vizhinjam</p></header>
        {/* Section 03 Gradient-Border KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="nest-card-border">
            <div className="nest-card-surface px-5 py-4 flex items-center justify-between">
              <div>
                <div className="nest-mono text-[11px] uppercase text-white/55">
                  Active ESP32 Nodes
                </div>
                <div className="text-2xl font-semibold text-white mt-1">
                  {units.length} Boat-mounted units
                </div>
              </div>
              <Radio className="w-5 h-5 text-[#ea2845]" />
            </div>
          </div>

          <div className="nest-card-border">
            <div className="nest-card-surface px-5 py-4 flex items-center justify-between">
              <div>
                <div className="nest-mono text-[11px] uppercase text-white/55">
                  Emergency Alerts
                </div>
                <div
                  className={`text-2xl font-semibold mt-1 ${activeAlerts.length > 0 ? "text-[#ea2845]" : "text-white"
                    }`}
                >
                  {activeAlerts.length} Active
                </div>
              </div>
              <ShieldAlert
                className={`w-5 h-5 ${activeAlerts.length > 0
                    ? "text-[#ea2845] animate-pulse"
                    : "text-white/65"
                  }`}
              />
            </div>
          </div>

          <div className="nest-card-border">
            <div className="nest-card-surface px-5 py-4 flex items-center justify-between">
              <div>
                <div className="nest-mono text-[11px] uppercase text-white/55">
                  GPS Fix Health
                </div>
                <div className="text-base font-semibold text-white mt-1.5">
                  <span className="text-[#4ade80]">{liveGpsCount} Live</span>
                  {" / "}
                  <span className="text-[#fbbf24]">{storedGpsCount} Stored</span>
                </div>
              </div>
              <Satellite className="w-5 h-5 text-[#f59e0b]" />
            </div>
          </div>

          <div className="nest-card-border">
            <div className="nest-card-surface px-5 py-4 flex items-center justify-between">
              <div>
                <div className="nest-mono text-[11px] uppercase text-white/55">
                  Pi Central Server
                </div>
                <div className="nest-mono text-xs font-bold text-white mt-2">
                  {browserDemo ? "Browser simulation" : sseConnected ? "SSE Live" : "Connecting..."} •{" "}
                  {controllerStatus?.totalPacketsRx ?? 0} RX
                </div>
              </div>
              <Server className="w-5 h-5 text-[#22c55e]" />
            </div>
          </div>
        </div>

        {/* Tab 1: Live Map & Multi-ESP32 Tracker */}
        {activeTab === "MAP" && (
          <div className="space-y-6">
            <div className="grid xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-8">
                <ShoreMap
                  units={units}
                  selectedUnitId={selectedUnitId}
                  onSelectUnit={setSelectedUnitId}
                  nowMs={nowMs}
                />
              </div>
              <div className="xl:col-span-4">
                <DeviceFleetList
                  units={units}
                  selectedUnitId={selectedUnitId}
                  onSelectUnit={setSelectedUnitId}
                  nowMs={nowMs}
                />
              </div>
            </div>

            {controllerStatus?.mode === "DEMO" && <details className="premium-controls"><summary>Simulation & connection controls</summary>
            <SimulationControlPanel
              units={units}
              selectedUnitId={selectedUnitId}
              onSelectUnit={setSelectedUnitId}
              sourceMode={sourceMode}
              onChangeSourceMode={setSourceMode}
              controllerStatus={controllerStatus}
              sseConnected={sseConnected}
              onTriggerAlert={(deviceId: string, alertType: Exclude<AlertType, "NONE">) => {
                void sendSimCommand({ type: "TRIGGER_ALERT", deviceId, alertType });
              }}
              onClearDeviceAlert={(deviceId: string) => {
                void sendSimCommand({ type: "CLEAR_DEVICE_ALERT", deviceId });
              }}
              onToggleGpsLoss={(deviceId: string) => {
                void sendSimCommand({ type: "TOGGLE_GPS_LOSS", deviceId });
              }}
              onStepGpsDrift={(deviceId: string) => {
                void sendSimCommand({ type: "STEP_GPS_DRIFT", deviceId });
              }}
              onToggleAutoDrift={() => {
                void sendSimCommand({
                  type: "SET_AUTO_DRIFT",
                  enabled: !(controllerStatus?.autoDriftEnabled ?? true),
                });
              }}
              onToggleDriftSpeed={() => {
                void sendSimCommand({
                  type: "SET_DRIFT_SPEED",
                  speed: controllerStatus?.driftSpeed === 2 ? 1 : 2,
                });
              }}
              onResetFleet={() => {
                setModalAlertId(null);
                seenAlertIdsRef.current.clear();
                void sendSimCommand({ type: "RESET_FLEET" });
              }}
              onIngestPacket={(pkt) => {
                void handleIngestPacket(pkt);
              }}
            />

            </details>}
            <AlertFeed
              alerts={alerts}
              nowMs={nowMs}
              onUpdateStatus={(id, status) => {
                void handleUpdateAlertStatus(id, status);
              }}
              onFocusDevice={(id) => setSelectedUnitId(id)}
            />
          </div>
        )}

        {activeTab === "SAFETY" && <MaritimeSafety units={units} alerts={alerts} now={nowMs} selected={selectedUnitId} onSelect={setSelectedUnitId} onAck={(id)=>void handleUpdateAlertStatus(id,"ACKNOWLEDGED")} />}
        {/* Tab 2: Navigation & Alert Simulator */}
        {activeTab === "SIMULATOR" && (
          <NavigationSimulator units={units} selectedUnitId={selectedUnitId} />
        )}

        {/* Tab 3: Hardware & Pinout Reference */}
        {activeTab === "HARDWARE" && <HardwareSpecsView />}

        {/* Tab 4: Project & Team */}
        {activeTab === "OVERVIEW" && (
          <ProjectOverviewView onNavigateTab={(tab) => setActiveTab(tab)} />
        )}
      </main>

      </div>
      <footer className="apple-footer">Shore Guide · Coastal safety research prototype <button onClick={handleCopyCommand}>{copiedCmd?"Copied":"Copy Pi bridge command"}</button></footer>
    </div>
  );
}
