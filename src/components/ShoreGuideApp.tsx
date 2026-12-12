"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Compass,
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
import { ProjectOverviewView } from "@/components/ProjectOverviewView";
import { ShoreMap } from "@/components/ShoreMap";
import { SimulationControlPanel } from "@/components/SimulationControlPanel";
import { ThemeHorizon } from "@/components/ThemeHorizon";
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

const MARQUEE_SPECS = [
  "ESP32 DEVKIT V1",
  "SX1278 433MHZ LORA (3.3V ONLY)",
  "NEO-6M GPS UART2",
  "QMC5883L COMPASS I2C",
  "MPU6050 FALL & IMMOBILITY",
  '0.96" SSD1306 OLED',
  "GPIO32 SOS → GND",
  "GPIO26 BUZZER • GPIO25 LED",
  "RASPBERRY PI CENTRAL SERVER",
  "~₹5,000 PROTOTYPE",
];

export function ShoreGuideApp() {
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
  const [showHero, setShowHero] = useState<boolean>(true);
  const [demoMenuOpen, setDemoMenuOpen] = useState<boolean>(false);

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
      // ignore transient network error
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

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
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

      {/* Section 01 Announcement Bar (#280016 or #c70b55 when active emergency) */}
      {activeAlerts.length > 0 ? (
        <div className="min-h-[44px] bg-[#c70b55] text-[#f9f7f5] px-4 py-2 flex flex-wrap items-center justify-center gap-3 fw-mono text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold animate-pulse">
            <Siren className="w-4 h-4" />
            ACTIVE EMERGENCY ({activeAlerts.length}):
          </span>
          <span>
            {activeAlerts[0].deviceId} ({activeAlerts[0].boatName}) —{" "}
            {activeAlerts[0].alertType.replace("_", " ")} @{" "}
            {activeAlerts[0].lat.toFixed(4)}°N, {activeAlerts[0].lon.toFixed(4)}°E
          </span>
          <button
            type="button"
            onClick={() => setModalAlertId(activeAlerts[0].id)}
            className="px-3 py-1 rounded-full bg-white text-[#280016] font-bold hover:bg-[#ffc0e7]"
          >
            Open Alert Modal
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedUnitId(activeAlerts[0].deviceId);
              setActiveTab("MAP");
            }}
            className="px-3 py-1 rounded-full border border-white/60 text-white hover:bg-white/15"
          >
            Focus Map →
          </button>
        </div>
      ) : (
        <div className="min-h-[44px] bg-[#280016] text-[#f9f7f5] px-4 py-2 flex flex-wrap items-center justify-center gap-3 fw-mono text-xs tracking-tight">
          <span>
            RASPBERRY PI SHORE CONTROLLER • PHASE 1 REPORT (OCTOBER 2026) — SEA TRIALS TO BE VERIFIED
          </span>
          <button
            type="button"
            onClick={() => setActiveTab("OVERVIEW")}
            className="text-[#ffc0e7] hover:underline inline-flex items-center gap-1"
          >
            Architecture &amp; Team →
          </button>
        </div>
      )}

      {/* Section 01 Sticky Header (#f9f7f5 + 1px #e2ddd8) */}
      <header className="sticky top-0 z-30 h-auto min-h-[68px] bg-[#f9f7f5]/95 backdrop-blur border-b border-[#e2ddd8]">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-8 lg:px-14 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => setActiveTab("MAP")}
            className="flex items-center gap-2.5 text-left"
          >
            {/* Beacon / Wave SVG Mark inspired by Fireworks sunburst geometry */}
            <svg
              width="34"
              height="20"
              viewBox="0 0 40 22"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M4 18L13 8M20 18V3M36 18L27 8M10 18L16 11M30 18L24 11"
                stroke="#280016"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="20" cy="18" r="2.5" fill="#c70b55" />
            </svg>
            <span className="fw-serif text-xl sm:text-2xl text-foreground tracking-tight">
              Shore Guide
            </span>
          </button>

          {/* Navigation Links */}
          <nav className="flex flex-wrap items-center gap-1 sm:gap-2">
            {(
              [
                { id: "MAP", label: "Live Map & Multi-ESP32 Tracker", icon: MapIcon },
                { id: "SIMULATOR", label: "Navigation & Alert Simulator", icon: Compass },
                { id: "HARDWARE", label: "Hardware & Pinout Reference", icon: Cpu },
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
                  className={`px-3 py-2 rounded-md text-xs sm:text-[13px] flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? "text-[#d6008b] font-bold bg-[#eee9e5]"
                      : "text-foreground hover:text-[#d6008b]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.id === "MAP" && activeAlerts.length > 0 && (
                    <span className="fw-mono ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-[#c70b55] text-white">
                      {activeAlerts.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Section 01 Split Action Pills */}
          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="h-[34px] px-3 rounded-full border border-[#280016] text-foreground hover:bg-[#eee9e5] fw-mono text-xs flex items-center gap-1.5 transition-colors"
              title="Toggle Raspberry Pi dashboard emergency siren"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#c70b55]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-muted" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? "Audio ON" : "Muted"}
              </span>
            </button>

            <div className="flex items-center h-[34px] rounded-full bg-[#c70b55] text-white border border-[#c70b55] fw-mono text-xs overflow-hidden">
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
                className="px-3 h-full hover:bg-[#a80849] transition-colors whitespace-nowrap"
              >
                Trigger SOS
              </button>
              <button
                type="button"
                onClick={() => setDemoMenuOpen((v) => !v)}
                className="px-2 h-full border-l border-white/40 hover:bg-[#a80849] flex items-center justify-center"
                aria-label="More Live Demo triggers"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {demoMenuOpen && (
              <div className="absolute right-0 top-[42px] w-56 p-1.5 rounded-xl border border-[#e2ddd8] bg-[#f9f7f5] shadow-xl z-50 flex flex-col gap-1 text-xs">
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
                  className="text-left px-3 py-2 rounded-md hover:bg-[#eee9e5] text-foreground"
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
                  className="text-left px-3 py-2 rounded-md hover:bg-[#eee9e5] text-foreground"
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
                  className="text-left px-3 py-2 rounded-md hover:bg-[#eee9e5] text-foreground"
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
                  className="text-left px-3 py-2 rounded-md hover:bg-[#eee9e5] text-[#c70b55] font-medium"
                >
                  Reset Fleet &amp; Alerts
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Section 02 Hero with WebGL ThemeHorizon + Marquee (on MAP tab when expanded) */}
      {activeTab === "MAP" && showHero && (
        <section className="relative overflow-hidden bg-[#f9f7f5] border-b border-border">
          <ThemeHorizon />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 50% 55% at 50% 100%, oklab(0.964 -0.002 0.051 / 0.45) 0%, oklab(0.952 -0.003 0.067 / 0.2) 25%, transparent 55%)",
            }}
          />

          <div className="relative z-10 max-w-[1480px] mx-auto px-4 sm:px-8 lg:px-14 pt-12 pb-6 space-y-10">
            <div className="text-center max-w-4xl mx-auto space-y-5">
              <div className="fw-mono text-xs sm:text-sm uppercase text-foreground">
                Dept. of ECE • College of Engineering Muttathara • Phase 1 Report
              </div>
              <h2 className="fw-serif text-4xl sm:text-5xl lg:text-[56px] leading-[1.08] text-foreground">
                Shore safety is survival. Own the rescue link.
              </h2>
              <p className="text-sm sm:text-lg text-foreground/85 max-w-2xl mx-auto leading-relaxed">
                Wearable ESP32 LoRa units with Haversine shore guidance, MPU6050 fall &amp; immobility detection, and a central Raspberry Pi shore monitoring controller (~₹5,000 prototype setup).
              </p>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={scrollToWorkspace}
                  className="fw-pill fw-pill-dark h-[50px] px-6 text-sm"
                >
                  Open Live Shore Map →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("SIMULATOR")}
                  className="fw-mono text-sm text-foreground hover:text-[#a01c78] px-3 py-2"
                >
                  Launch OLED Simulator →
                </button>
                <button
                  type="button"
                  onClick={() => setShowHero(false)}
                  className="fw-mono text-xs text-muted hover:text-foreground px-2 py-1"
                >
                  [Collapse Banner]
                </button>
              </div>
            </div>

            {/* Section 02 Marquee Strip */}
            <div className="fw-marquee-wrap py-2">
              <div className="fw-marquee-track">
                {[...MARQUEE_SPECS, ...MARQUEE_SPECS].map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="fw-mono text-xs text-[#280016]/85 px-8 whitespace-nowrap flex items-center gap-3"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#c70b55]" />
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Workspace */}
      <main
        id="shore-live-workspace"
        className="flex-1 max-w-[1480px] w-full mx-auto px-4 sm:px-8 lg:px-14 py-6 space-y-6"
      >
        {/* Collapsed hero restore link */}
        {activeTab === "MAP" && !showHero && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowHero(true)}
              className="fw-mono text-xs text-accent-primary hover:underline"
            >
              + Show Horizon Hero Banner
            </button>
          </div>
        )}

        {/* KPI Sand Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="fw-sand-card !rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="fw-sand-card-glow">
              <span />
            </div>
            <div>
              <div className="fw-mono text-[11px] uppercase text-muted">
                Active ESP32 Nodes
              </div>
              <div className="fw-serif text-3xl text-foreground mt-0.5">
                {units.length} Wearables
              </div>
            </div>
            <Radio className="w-5 h-5 text-accent-primary" />
          </div>

          <div className="fw-sand-card !rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="fw-sand-card-glow">
              <span />
            </div>
            <div>
              <div className="fw-mono text-[11px] uppercase text-muted">
                Emergency Alerts
              </div>
              <div
                className={`fw-serif text-3xl mt-0.5 ${
                  activeAlerts.length > 0
                    ? "text-accent-primary"
                    : "text-foreground"
                }`}
              >
                {activeAlerts.length} Active
              </div>
            </div>
            <ShieldAlert
              className={`w-5 h-5 ${
                activeAlerts.length > 0
                  ? "text-accent-primary animate-pulse"
                  : "text-foreground"
              }`}
            />
          </div>

          <div className="fw-sand-card !rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="fw-sand-card-glow">
              <span />
            </div>
            <div>
              <div className="fw-mono text-[11px] uppercase text-muted">
                GPS Fix Health
              </div>
              <div className="text-base font-bold text-foreground mt-1">
                <span className="text-accent-safe">{liveGpsCount} Live</span>
                {" / "}
                <span className="text-accent-tertiary">{storedGpsCount} Stored</span>
              </div>
            </div>
            <Satellite className="w-5 h-5 text-accent-tertiary" />
          </div>

          <div className="fw-sand-card !rounded-2xl px-5 py-4 flex items-center justify-between">
            <div className="fw-sand-card-glow">
              <span />
            </div>
            <div>
              <div className="fw-mono text-[11px] uppercase text-muted">
                Pi Central Server
              </div>
              <div className="fw-mono text-xs font-bold text-foreground mt-1.5">
                {sseConnected ? "SSE Live" : "Connecting..."} •{" "}
                {controllerStatus?.totalPacketsRx ?? 0} RX
              </div>
            </div>
            <Server className="w-5 h-5 text-foreground" />
          </div>
        </div>

        {/* Tab 1: Live Map & Multi-ESP32 Tracker */}
        {activeTab === "MAP" && (
          <div className="space-y-6">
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
          <ProjectOverviewView
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}
      </main>

      {/* Section 10 Dark #280016 Footer */}
      <footer className="bg-[#280016] text-[#f9f7f5] mt-12">
        <div className="max-w-[1480px] mx-auto px-4 sm:px-8 lg:px-14 pt-14 pb-8 space-y-12">
          {/* Phase 1 Verification Check Badges */}
          <ul className="flex flex-wrap gap-6 text-xs sm:text-sm">
            {[
              "Phase 1 Architecture (Oct 2026)",
              "Raspberry Pi SSE Backend Active",
              "SX1278 3.3V Safety Enforced",
              "Sea Trials Pending Verification",
            ].map((badge) => (
              <li key={badge} className="flex items-center gap-2">
                <Check className="w-4 h-4 text-[#ffc0e7]" />
                <span>{badge}</span>
              </li>
            ))}
          </ul>

          {/* Multi-Column Links */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8">
            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Dashboard</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTab("MAP")}
                    className="hover:text-white text-left"
                  >
                    Live Shore Map
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTab("SIMULATOR")}
                    className="hover:text-white text-left"
                  >
                    OLED Simulator
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTab("HARDWARE")}
                    className="hover:text-white text-left"
                  >
                    Pinout &amp; BOM
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveTab("OVERVIEW")}
                    className="hover:text-white text-left"
                  >
                    Project &amp; Team
                  </button>
                </li>
              </ul>
            </div>

            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Wearable Node</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                <li>ESP32 DevKit V1</li>
                <li>NEO-6M GPS (UART2)</li>
                <li>QMC5883L + MPU6050</li>
                <li>SX1278 LoRa (3.3V)</li>
              </ul>
            </div>

            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Pi Controller</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                <li>GET /api/state</li>
                <li>GET /api/stream (SSE)</li>
                <li>POST /api/telemetry</li>
                <li>scripts/pi_lora_bridge.py</li>
              </ul>
            </div>

            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Team Members</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                {PROJECT_METADATA.team.map((m) => (
                  <li key={m.regNo}>
                    {m.name} ({m.regNo})
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Mentors</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                {PROJECT_METADATA.mentors.map((mentor) => (
                  <li key={mentor.name}>
                    {mentor.name} — {mentor.role}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[#f9f7f5]/50 pt-4 space-y-3">
              <h3 className="text-sm font-normal">Institution</h3>
              <ul className="space-y-1.5 fw-mono text-xs text-[#c9c2c2]">
                <li>Dept. of ECE</li>
                <li>CEM Muttathara</li>
                <li>CAPE Kerala</li>
                <li>KTU (2026–2027)</li>
              </ul>
            </div>
          </div>

          {/* Bottom Legal / Academic Row */}
          <div className="border-t border-[#3d1e2c] pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <svg
                width="28"
                height="16"
                viewBox="0 0 40 22"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4 18L13 8M20 18V3M36 18L27 8M10 18L16 11M30 18L24 11"
                  stroke="#f9f7f5"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="20" cy="18" r="2.5" fill="#ffc0e7" />
              </svg>
              <span className="fw-serif text-xl text-white">Shore Guide</span>
            </div>

            <div className="fw-mono text-[11px] uppercase text-[#c9c2c2] flex flex-wrap items-center gap-4">
              <span>{PROJECT_METADATA.phaseBadge}</span>
              <span>|</span>
              <span>Est. Prototype {PROJECT_METADATA.estimatedCost}</span>
              <span>|</span>
              <span>Sea Trials Pending Verification</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
