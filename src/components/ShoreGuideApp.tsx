"use client";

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
import { createInitialFleet } from "@/data/coastline";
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

type ActiveTab = "MAP" | "SIMULATOR" | "HARDWARE" | "OVERVIEW";

const SSR_BASELINE_TS = 1791900000000;

export function ShoreGuideApp() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const saved = localStorage.getItem("shore-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    else if (window.matchMedia("(prefers-color-scheme: dark)").matches) setTheme("dark");
  }, []);
  const [activeTab, setActiveTab] = useState<ActiveTab>("MAP");
  const [units, setUnits] = useState<FishermanUnit[]>(() =>
    createInitialFleet(SSR_BASELINE_TS)
  );
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [controllerStatus, setControllerStatus] =
    useState<PiControllerStatus | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const [selectedUnitId, setSelectedUnitId] = useState<string>("SG-NODE-01");
  const [sourceMode, setSourceMode] =
    useState<TelemetrySourceMode>("PI_BACKEND");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(SSR_BASELINE_TS);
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

    let es: EventSource | null = null;
    let initialLoaded = false;

    fetch("/api/state", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: (PiStateSnapshot & { ok?: boolean }) | null) => {
        if (data && Array.isArray(data.units)) {
          initialLoaded = true;
          applySnapshot(data, false);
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
          applySnapshot(snap, initialLoaded);
          initialLoaded = true;
          setSseConnected(true);
        } catch {
          // ignore malformed SSE payload
        }
      });
      es.addEventListener("error", () => {
        setSseConnected(false);
      });
    }

    return () => {
      window.clearInterval(clock);
      es?.close();
    };
  }, [applySnapshot]);

  const sendSimCommand = async (payload: Record<string, unknown>) => {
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
    try {
      const res = await fetch("/api/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alertId, status, operatorNote }),
      });
      if (res.ok) {
        const data = (await res.json()) as { snapshot?: PiStateSnapshot };
        if (data.snapshot) {
          applySnapshot(data.snapshot, false);
        }
      }
    } catch {
      // ignore
    }
    if (modalAlertId === alertId && status !== "ACTIVE") {
      setModalAlertId(null);
    }
  };

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a.status === "ACTIVE"),
    [alerts]
  );

  const modalAlert = useMemo(
    () =>
      modalAlertId
        ? alerts.find((a) => a.id === modalAlertId && a.status === "ACTIVE") ?? null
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

      {/* Persistent Active Distress Banner */}
      {activeAlerts.length > 0 && (
        <div className="bg-[#ea2845] text-white px-4 py-2.5 border-b border-white/20 sticky top-0 z-50">
          <div className="max-w-[1340px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2.5">
              <Siren className="w-4 h-4 animate-bounce shrink-0" />
              <span className="nest-mono font-bold">
                ACTIVE EMERGENCY ({activeAlerts.length}):
              </span>
              <span className="font-medium">
                {activeAlerts[0].deviceId} ({activeAlerts[0].boatName}) —{" "}
                {activeAlerts[0].alertType.replace("_", " ")} @{" "}
                <span className="nest-mono">
                  {activeAlerts[0].lat.toFixed(4)}°N,{" "}
                  {activeAlerts[0].lon.toFixed(4)}°E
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

      {/* Section 01 Framed Crimson Aurora Hero + Floating Glass Pill Navbar */}
      <div className="p-3 sm:p-6 lg:p-8 pb-0">
        <section className="nest-aurora-panel border border-white/10">


          <div className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-8 pt-6 pb-8 space-y-10">
            {/* Floating Glass Pill Navbar */}
            <div
              className="nest-nav-wrap"
              style={
                {
                  "--x": `${navGlow.x}px`,
                  "--y": `${navGlow.y}px`,
                } as React.CSSProperties
              }
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setNavGlow({ x: e.clientX - r.left, y: e.clientY - r.top });
              }}
              onMouseLeave={() => setNavGlow({ x: -999, y: 0 })}
            >
              <div className="nest-nav-panel px-4 sm:px-6 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
                {/* Brand Mark */}
                <button
                  type="button"
                  onClick={() => setActiveTab("MAP")}
                  className="flex items-center gap-2.5 text-left shrink-0"
                >
                  <div className="w-8 h-8 rounded-full bg-[#ea2845] flex items-center justify-center shadow-[0_0_20px_rgba(234,40,69,0.5)]">
                    <Radio className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <span className="text-sm sm:text-base font-bold tracking-tight text-white block leading-none">
                      SHORE GUIDE
                    </span>
                    <span className="nest-mono text-[10px] text-white/60 whitespace-nowrap">
                      Raspberry Pi Controller
                    </span>
                  </div>
                </button>

                {/* Primary Navigation Links */}
                <nav className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                  {(
                    [
                      { id: "MAP", label: "Live Tracker", icon: MapIcon },
                      { id: "SIMULATOR", label: "Nav Simulator", icon: Compass },
                      { id: "HARDWARE", label: "Hardware & Pinouts", icon: Cpu },
                      { id: "OVERVIEW", label: "Project & Team", icon: Info },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3 py-2 rounded-full text-xs sm:text-[13px] flex items-center gap-1.5 transition-all ${isActive
                            ? "bg-white/15 text-white font-semibold"
                            : "text-white/65 hover:text-white hover:bg-white/5"
                          }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                        {tab.id === "MAP" && activeAlerts.length > 0 && (
                          <span className="nest-mono ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-[#ea2845] text-white">
                            {activeAlerts.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                {/* Actions */}
                <div className="flex items-center gap-2 relative">
                  <button type="button" className="premium-theme-toggle" aria-label="Switch color theme" onClick={() => { const next = theme === "light" ? "dark" : "light"; setTheme(next); localStorage.setItem("shore-theme", next); }}>{theme === "light" ? "☾ Dark" : "☀ Light"}</button>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    className="h-9 px-3 rounded-full border border-white/15 bg-black/50 text-white/85 hover:text-white nest-mono text-xs flex items-center gap-1.5"
                    title="Toggle Raspberry Pi dashboard emergency siren"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-[#ea2845]" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-white/45" />
                    )}
                    <span className="hidden sm:inline">
                      {soundEnabled ? "Audio ON" : "Muted"}
                    </span>
                  </button>

                  <div className="flex items-center h-9 rounded-full bg-[#ea2845] text-white nest-mono text-xs overflow-hidden shadow-[0_0_20px_rgba(234,40,69,0.35)]">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("MAP");
                        void sendSimCommand({
                          type: "TRIGGER_ALERT",
                          deviceId: selectedUnitId,
                          alertType: "SOS_MANUAL",
                        });
                      }}
                      className="px-3 h-full hover:bg-[#d01e39] transition-colors font-semibold whitespace-nowrap"
                    >
                      Demo SOS
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemoMenuOpen((v) => !v)}
                      className="px-2 h-full border-l border-white/30 hover:bg-[#d01e39] flex items-center justify-center"
                      aria-label="More Live Demo triggers"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {demoMenuOpen && (
                    <div className="absolute right-0 top-[44px] w-56 p-1.5 rounded-2xl border border-white/15 bg-[#121011]/95 backdrop-blur shadow-2xl z-50 flex flex-col gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMenuOpen(false);
                          setActiveTab("MAP");
                          void sendSimCommand({
                            type: "TRIGGER_ALERT",
                            deviceId: selectedUnitId,
                            alertType: "FALL_DETECTED",
                          });
                        }}
                        className="text-left px-3 py-2 rounded-xl hover:bg-white/10 text-white"
                      >
                        Simulate Fall (MPU6050)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMenuOpen(false);
                          setActiveTab("MAP");
                          void sendSimCommand({
                            type: "TRIGGER_ALERT",
                            deviceId: selectedUnitId,
                            alertType: "IMMOBILITY",
                          });
                        }}
                        className="text-left px-3 py-2 rounded-xl hover:bg-white/10 text-white"
                      >
                        Simulate Immobility
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMenuOpen(false);
                          setActiveTab("MAP");
                          void sendSimCommand({
                            type: "TOGGLE_GPS_LOSS",
                            deviceId: selectedUnitId,
                          });
                        }}
                        className="text-left px-3 py-2 rounded-xl hover:bg-white/10 text-white"
                      >
                        Toggle GPS Loss ({selectedUnitId})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMenuOpen(false);
                          setModalAlertId(null);
                          seenAlertIdsRef.current.clear();
                          void sendSimCommand({ type: "RESET_FLEET" });
                        }}
                        className="text-left px-3 py-2 rounded-xl hover:bg-white/10 text-[#ea2845] font-semibold"
                      >
                        Reset Fleet &amp; Alerts
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Hero Body (collapsible on MAP tab) */}
            {activeTab === "MAP" && showHero && (
              <div className="pt-4 pb-6 relative">
                <div className="text-center max-w-4xl mx-auto space-y-5">
                  <div className="nest-eyebrow inline-flex items-center gap-2">
                    <span>
                      {/* {"{ DEPT. OF ECE • CEM MUTTATHARA • PHASE 1 REPORT }"} */}
                    </span>
                    <span className="nest-cursor">_</span>
                  </div>

                  <h1 className="text-4xl sm:text-6xl lg:text-[74px] font-medium leading-[0.98] tracking-tight text-white">
                    SHORE GUIDE
                  </h1>

                  <p className="nest-mono text-xs sm:text-sm text-white/80 max-w-2xl mx-auto leading-relaxed">
                    {/* Wearable ESP32 LoRa nodes with Haversine direction-to-land guidance, MPU6050 fall &amp; immobility alerting, and a central Raspberry Pi monitoring controller (~₹5,000 prototype setup). */}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
                    <button
                      type="button"
                      onClick={scrollToWorkspace}
                      className="nest-btn nest-btn-light px-6 py-4 text-sm"
                    >
                      Open Live Shore Map
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("SIMULATOR")}
                      className="nest-btn nest-btn-dark px-6 py-4 text-sm"
                    >
                      Launch OLED Simulator
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHero(false)}
                      className="nest-mono text-xs text-white/55 hover:text-white px-2 py-2"
                    >
                      [Collapse Hero]
                    </button>
                  </div>
                </div>

                {/* Section 01 Bottom-Right Stats */}
                <div className="mt-8 lg:mt-0 lg:absolute lg:right-0 lg:bottom-0 nest-mono text-xs text-center lg:text-right space-y-1.5">
                  <div>
                    <span className="text-white/60 mr-3">Wearable Nodes</span>
                    <strong className="text-white">{units.length} Active</strong>
                  </div>
                  <div>
                    <span className="text-white/60 mr-3">Prototype Budget</span>
                    <strong className="text-white">~₹5,000</strong>
                  </div>
                  <div>
                    <span className="text-white/60 mr-3">Sea Trials</span>
                    <strong className="text-[#f47a87]">Oct 2026 • Pending</strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Main Content Workspace */}
      <main
        id="shore-live-workspace"
        className="flex-1 max-w-[1380px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6"
      >
        {activeTab === "MAP" && !showHero && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowHero(true)}
              className="nest-mono text-xs text-[#f47a87] hover:underline"
            >
              + Expand Hero Banner
            </button>
          </div>
        )}

        <header className="premium-heading"><p>SHORE OPERATIONS / PROTOTYPE</p><h1>{activeTab === "MAP" ? "Fleet overview" : activeTab === "SIMULATOR" ? "Navigation simulator" : activeTab === "HARDWARE" ? "Hardware reference" : "Project overview"}</h1><p>Coastal safety · Muttathara to Vizhinjam</p></header>
        {/* Section 03 Gradient-Border KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="nest-card-border">
            <div className="nest-card-surface px-5 py-4 flex items-center justify-between">
              <div>
                <div className="nest-mono text-[11px] uppercase text-white/55">
                  Active ESP32 Nodes
                </div>
                <div className="text-2xl font-semibold text-white mt-1">
                  {units.length} Wearables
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
                  {sseConnected ? "SSE Live" : "Connecting..."} •{" "}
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

            <details className="premium-controls"><summary>Simulation & connection controls</summary>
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

            </details>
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

      {/* Section 15 NestJS Rounded Footer Panel with Command Spotlight & Aurora Curtain */}
      <footer className="relative overflow-hidden p-3 sm:p-6 lg:p-8 pt-6">
        {/* Bottom Red Background Aurora Curtain */}
        <div
          className="absolute inset-x-0 bottom-0 top-[35%] pointer-events-none overflow-hidden"
          style={{
            background: "linear-gradient(to right, #ea2845, #780f20, #050303)",
          }}
        >
          <div className="absolute inset-0">
            <NestFieldCanvas kind="aurora" />
          </div>
          <div
            className="absolute inset-0"
            style={{
              background: "linear-gradient(to top, transparent 55%, #050303 100%)",
            }}
          />
        </div>

        <div className="relative z-10 max-w-[1380px] mx-auto nest-footer-panel">
          <div className="nest-svg-noise" />

          {/* Giant Command Copy Spotlight */}
          <div
            className="relative z-10 py-14 px-6 flex flex-col items-center justify-center text-center cursor-pointer"
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setSpotlightPos({
                x: ((e.clientX - r.left) / r.width) * 100,
                y: ((e.clientY - r.top) / r.height) * 100,
              });
            }}
            onClick={handleCopyCommand}
            title="Click to copy Raspberry Pi serial bridge command"
          >
            <div className="relative inline-block font-normal tracking-tight text-2xl sm:text-4xl lg:text-6xl select-none">
              <div className="text-white/10">
                $ python3 scripts/pi_lora_bridge.py
              </div>
              <div
                className="absolute inset-0 text-white pointer-events-none"
                style={{
                  maskImage: `radial-gradient(circle 280px at ${spotlightPos.x}% ${spotlightPos.y}%, white 0%, transparent 90%)`,
                  WebkitMaskImage: `radial-gradient(circle 280px at ${spotlightPos.x}% ${spotlightPos.y}%, white 0%, transparent 90%)`,
                }}
              >
                $ python3 scripts/pi_lora_bridge.py
              </div>
            </div>

            <div className="nest-mono text-[11px] uppercase text-white/55 mt-6 inline-flex items-center gap-2">
              {copiedCmd ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                  <span className="text-[#4ade80]">COPIED BRIDGE COMMAND</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{"{ CLICK TO COPY • PI SERIAL BRIDGE }"}</span>
                </>
              )}
              <span className="nest-cursor">_</span>
            </div>
          </div>

          {/* Lower Two-Column Footer Grid */}
          <div className="relative z-10 grid lg:grid-cols-12 border-t border-[#262626]">
            {/* Left Wave-Field Status Box */}
            <div className="lg:col-span-4 relative overflow-hidden p-8 sm:p-10 border-b lg:border-b-0 lg:border-r border-[#262626] bg-[#151515]">
              <div className="absolute inset-0 opacity-65">
                <NestFieldCanvas kind="waves" />
              </div>
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "linear-gradient(to top left, transparent 0%, #151515 55%)",
                }}
              />

              <div className="relative z-10 space-y-3">
                <h4 className="text-lg font-semibold text-white">
                  SHORE GUIDE •
                </h4>
                <p className="nest-mono text-xs text-white/70 leading-relaxed">
                  Raspberry Pi central shore monitoring server. Connects ESP32 LoRa receivers over USB UART (/dev/ttyUSB0 @ 115200) and broadcasts live emergency telemetry via SSE.
                </p>
                <div className="pt-2 flex flex-wrap gap-2 nest-mono text-[11px]">
                  <span className="px-3 py-1 rounded-full bg-white/10 border border-white/15 text-white">
                    ~₹5,000 Prototype
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#ea2845]/20 border border-[#ea2845]/40 text-[#f47a87]">
                    Sea Trials Pending
                  </span>
                </div>
              </div>
            </div>

            {/* Right 4-Column Directory */}
            <div className="lg:col-span-8 p-8 sm:p-10 flex flex-col justify-between gap-10">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
                <div className="space-y-3">
                  <h5 className="nest-mono text-[11px] uppercase text-[#9b9a9a]">
                    DASHBOARD
                  </h5>
                  <ul className="space-y-2 font-semibold text-white/90">
                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("MAP")}
                        className="hover:underline underline-offset-4"
                      >
                        Live Shore Map
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("SIMULATOR")}
                        className="hover:underline underline-offset-4"
                      >
                        OLED Simulator
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("HARDWARE")}
                        className="hover:underline underline-offset-4"
                      >
                        Hardware Pinouts
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => setActiveTab("OVERVIEW")}
                        className="hover:underline underline-offset-4"
                      >
                        Project &amp; Team
                      </button>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <h5 className="nest-mono text-[11px] uppercase text-[#9b9a9a]">
                    PI ENDPOINTS
                  </h5>
                  <ul className="space-y-2 nest-mono text-white/80">
                    <li>GET /api/state</li>
                    <li>GET /api/stream</li>
                    <li>POST /api/telemetry</li>
                    <li>POST /api/alerts</li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <h5 className="nest-mono text-[11px] uppercase text-[#9b9a9a]">
                    TEAM MEMBERS
                  </h5>
                  <ul className="space-y-2 text-white/80">
                    {PROJECT_METADATA.team.map((m) => (
                      <li key={m.regNo}>{m.name}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3">
                  <h5 className="nest-mono text-[11px] uppercase text-[#9b9a9a]">
                    INSTITUTION
                  </h5>
                  <ul className="space-y-2 text-white/80">
                    <li>Dept. of ECE</li>
                    <li>CEM Muttathara</li>
                    <li>CAPE Kerala</li>
                    <li>KTU ({PROJECT_METADATA.academicYear})</li>
                  </ul>
                </div>
              </div>

              <div className="pt-6 border-t border-[#262626] flex flex-wrap items-center justify-between gap-3 nest-mono text-[11px] uppercase text-[#9b9a9a]">
                <span>{PROJECT_METADATA.phaseBadge}</span>
                <span>
                  GUIDE: BIJU P • COORDINATOR: SAJI JUSTUS • HOD: DR. BIJU KUMAR R
                </span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
