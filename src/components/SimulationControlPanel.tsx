"use client";

import React, { useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Cable,
  CheckCircle2,
  Cpu,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  Send,
  Server,
  Siren,
  Terminal,
} from "lucide-react";
import { NestAuroraBackground } from "@/components/NestAuroraBackground";
import { parseIncomingLine } from "@/lib/packetParser";
import type {
  AlertType,
  FishermanUnit,
  IncomingTelemetryPacket,
  PiControllerStatus,
  TelemetrySourceMode,
} from "@/types/telemetry";

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

interface SimulationControlPanelProps {
  units: FishermanUnit[];
  selectedUnitId: string;
  onSelectUnit: (id: string) => void;
  sourceMode: TelemetrySourceMode;
  onChangeSourceMode: (mode: TelemetrySourceMode) => void;
  controllerStatus: PiControllerStatus | null;
  sseConnected: boolean;
  onTriggerAlert: (deviceId: string, alertType: Exclude<AlertType, "NONE">) => void;
  onClearDeviceAlert: (deviceId: string) => void;
  onToggleGpsLoss: (deviceId: string) => void;
  onStepGpsDrift: (deviceId: string) => void;
  onToggleAutoDrift: () => void;
  onToggleDriftSpeed: () => void;
  onResetFleet: () => void;
  onIngestPacket: (packet: IncomingTelemetryPacket) => void;
}

export function SimulationControlPanel({
  units,
  selectedUnitId,
  onSelectUnit,
  sourceMode,
  onChangeSourceMode,
  controllerStatus,
  sseConnected,
  onTriggerAlert,
  onClearDeviceAlert,
  onToggleGpsLoss,
  onStepGpsDrift,
  onToggleAutoDrift,
  onToggleDriftSpeed,
  onResetFleet,
  onIngestPacket,
}: SimulationControlPanelProps) {
  const [showPiBridge, setShowPiBridge] = useState(false);
  const [rawPacketInput, setRawPacketInput] = useState(
    '{"id":"SG-NODE-02","lat":8.425,"lon":76.908,"alert":"SOS","gpsValid":true,"heading":52,"bat":3.88,"rssi":-79}'
  );
  const [serialStatus, setSerialStatus] = useState<string>("Not connected");
  const [serialConnected, setSerialConnected] = useState(false);
  const [bridgeFeedback, setBridgeFeedback] = useState<string | null>(null);
  const serialPortRef = useRef<SerialPortLike | null>(null);
  const readerCancelRef = useRef<(() => Promise<void>) | null>(null);

  const selectedUnit = units.find((u) => u.id === selectedUnitId) ?? units[0];
  const autoDrift = controllerStatus?.autoDriftEnabled ?? true;
  const driftSpeed = controllerStatus?.driftSpeed ?? 1;

  const handleConnectWebSerial = async () => {
    const nav = navigator as unknown as {
      serial?: { requestPort: () => Promise<SerialPortLike> };
    };
    if (!nav.serial) {
      setSerialStatus(
        "Web Serial API unavailable in this browser — use Raspberry Pi scripts/pi_lora_bridge.py or HTTP POST."
      );
      return;
    }

    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate: 115200 });
      serialPortRef.current = port;
      setSerialConnected(true);
      setSerialStatus("Connected @ 115200 baud — streaming to Pi backend");
      onChangeSourceMode("WEB_SERIAL");

      if (port.readable) {
        const decoder = new TextDecoderStream();
        const readableClosed = port.readable.pipeTo(
          decoder.writable as unknown as WritableStream<Uint8Array>
        );
        const reader = decoder.readable.getReader();
        readerCancelRef.current = async () => {
          try {
            await reader.cancel();
            await readableClosed.catch(() => undefined);
          } catch {
            // ignore
          }
        };

        let buffer = "";
        void (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              if (value) {
                buffer += value;
                const lines = buffer.split(/\r?\n/);
                buffer = lines.pop() ?? "";
                for (const line of lines) {
                  const packet = parseIncomingLine(line, "ESP32 USB Serial");
                  if (packet) {
                    onIngestPacket(packet);
                  }
                }
              }
            }
          } catch {
            setSerialStatus("Serial stream closed");
            setSerialConnected(false);
          }
        })();
      }
    } catch (err) {
      setSerialStatus(
        err instanceof Error ? err.message : "Serial connection cancelled"
      );
    }
  };

  const handleDisconnectSerial = async () => {
    if (readerCancelRef.current) {
      await readerCancelRef.current();
      readerCancelRef.current = null;
    }
    if (serialPortRef.current) {
      try {
        await serialPortRef.current.close();
      } catch {
        // ignore
      }
      serialPortRef.current = null;
    }
    setSerialConnected(false);
    setSerialStatus("Disconnected");
    onChangeSourceMode("PI_BACKEND");
  };

  const handleInjectRaw = () => {
    const parsed = parseIncomingLine(rawPacketInput, "Pi Manual Packet Inject");
    if (!parsed) {
      setBridgeFeedback(
        "Invalid packet. Use JSON or CSV: ID,LAT,LON,ALERT,POS,HEADING,BAT,RSSI"
      );
      return;
    }
    onIngestPacket(parsed);
    setBridgeFeedback(`Sent ${parsed.id} (${parsed.alert ?? "NONE"}) to Pi backend`);
  };

  return (
    <div className="nest-aurora-panel border border-white/15 p-6 sm:p-8 space-y-5">
      <NestAuroraBackground />

      <div className="relative z-10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="nest-eyebrow flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-[#22c55e] animate-pulse" />
              <span>{"{ LIVE DEMO MODE • RASPBERRY PI CONTROLLER }"}</span>
              <span className="nest-cursor">_</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-white tracking-tight">
              Multi-ESP32 Telemetry &amp; Distress Simulation Bench
            </h2>
            <p className="nest-mono text-xs text-white/75 max-w-2xl">
              Trigger manual SOS, suspected boat damage, prolonged immobility, or GPS loss events through the Raspberry Pi Node.js backend, or bridge a physical Shore ESP32 over serial.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="nest-mono px-3 py-1.5 rounded-full bg-black/55 border border-white/15 text-white flex items-center gap-1.5 backdrop-blur">
              <Server className="w-3.5 h-3.5 text-[#ea2845]" />
              {sseConnected
                ? `SSE Live (${controllerStatus?.hostname ?? "pi-node"})`
                : "Connecting SSE..."}
            </span>

            {controllerStatus && (
              <span className="nest-mono px-3 py-1.5 rounded-full bg-black/45 border border-white/15 text-white/80">
                RX: {controllerStatus.totalPacketsRx} pkts • Up {controllerStatus.uptimeSec}s
              </span>
            )}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-3.5 items-end pt-4 border-t border-white/15">
          <div className="lg:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="sim-target-unit"
              className="nest-mono text-[11px] uppercase text-white/70"
            >
              Target ESP32 Node
            </label>
            <select
              id="sim-target-unit"
              value={selectedUnit?.id ?? ""}
              onChange={(e) => onSelectUnit(e.target.value)}
              className="bg-black/65 border border-white/20 rounded-2xl px-3.5 py-2.5 text-xs text-white nest-mono"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id} className="bg-[#121212] text-white">
                  {u.id} — {u.boatName} ({u.alertType === "NONE" ? "OK" : u.alertType})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectedUnit && onTriggerAlert(selectedUnit.id, "SOS_MANUAL")}
              className="nest-btn nest-btn-light px-4 py-2.5 text-xs"
            >
              <Siren className="w-3.5 h-3.5 text-[#ea2845]" />
              Trigger SOS (GPIO32)
            </button>

            <button
              type="button"
              onClick={() => selectedUnit && onTriggerAlert(selectedUnit.id, "BOAT_DAMAGE_SUSPECTED")}
              className="nest-btn nest-btn-dark px-3.5 py-2.5 text-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-[#ea2845]" />
              Simulate Boat Damage
            </button>

            <button
              type="button"
              onClick={() => selectedUnit && onTriggerAlert(selectedUnit.id, "IMMOBILITY")}
              className="nest-btn nest-btn-dark px-3.5 py-2.5 text-xs"
            >
              <Activity className="w-3.5 h-3.5 text-[#f59e0b]" />
              Immobility
            </button>

            <button
              type="button"
              onClick={() => selectedUnit && onToggleGpsLoss(selectedUnit.id)}
              className={`nest-btn px-3.5 py-2.5 text-xs ${
                selectedUnit && !selectedUnit.gpsValid
                  ? "bg-[#f59e0b] text-[#050303]"
                  : "nest-btn-dark"
              }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              {selectedUnit && !selectedUnit.gpsValid ? "Restore GPS" : "Drop GPS Fix"}
            </button>

            <button
              type="button"
              onClick={() => selectedUnit && onStepGpsDrift(selectedUnit.id)}
              className="nest-btn nest-btn-dark px-3.5 py-2.5 text-xs"
            >
              <Navigation className="w-3.5 h-3.5 text-white/80" />
              Drift Step
            </button>

            {selectedUnit && selectedUnit.alertType !== "NONE" && (
              <button
                type="button"
                onClick={() => onClearDeviceAlert(selectedUnit.id)}
                className="nest-btn px-3.5 py-2.5 text-xs bg-[#22c55e] text-[#050303]"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Clear Alert
              </button>
            )}
          </div>

          <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-1.5">
            <button
              type="button"
              onClick={onToggleAutoDrift}
              className="nest-btn nest-btn-dark px-3 py-2.5 text-xs"
            >
              {autoDrift ? (
                <Pause className="w-3.5 h-3.5 text-[#22c55e]" />
              ) : (
                <Play className="w-3.5 h-3.5 text-white/70" />
              )}
              {autoDrift ? "Drift ON" : "Paused"}
            </button>

            <button
              type="button"
              onClick={onToggleDriftSpeed}
              className="nest-btn nest-btn-dark px-3 py-2.5 text-xs nest-mono"
              title="Toggle simulation tick rate"
            >
              {driftSpeed}x
            </button>

            <button
              type="button"
              onClick={onResetFleet}
              className="nest-btn nest-btn-dark px-3 py-2.5 text-xs"
              title="Reset demo fleet"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={() => setShowPiBridge((v) => !v)}
              className="nest-btn nest-btn-crimson px-3 py-2.5 text-xs"
            >
              <Terminal className="w-3.5 h-3.5" />
              {showPiBridge ? "Hide Bridge" : "Pi Bridge"}
            </button>
          </div>
        </div>

        {showPiBridge && (
          <div className="pt-4 border-t border-white/15 grid md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-black/65 border border-white/15 p-4 space-y-2.5 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#ea2845]" />
                  Raspberry Pi Serial Bridge &amp; Web Serial
                </span>
                <span className="nest-mono text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white">
                  {sourceMode === "WEB_SERIAL" ? "USB Serial Active" : "Pi Backend"}
                </span>
              </div>

              <div className="text-[11px] text-white/75 space-y-1.5">
                <div>
                  Run <code className="text-[#f47a87]">scripts/pi_lora_bridge.py</code> on the Raspberry Pi to pipe ESP32 Shore Receiver packets into{" "}
                  <code className="text-[#f47a87]">POST /api/telemetry</code>:
                </div>
                <pre className="p-2.5 rounded-xl bg-[#0b0b0b] border border-[#262626] overflow-x-auto text-[10px] nest-mono text-white/90">
{`python3 scripts/pi_lora_bridge.py --port /dev/ttyUSB0 --baud 115200`}
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!serialConnected ? (
                  <button
                    type="button"
                    onClick={handleConnectWebSerial}
                    className="nest-btn nest-btn-light px-3.5 py-2 text-xs"
                  >
                    <Cable className="w-3.5 h-3.5" />
                    Connect Browser USB Serial
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleDisconnectSerial}
                    className="nest-btn nest-btn-crimson px-3.5 py-2 text-xs"
                  >
                    Disconnect Serial
                  </button>
                )}
                <span className="text-[11px] text-white/65">{serialStatus}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-black/65 border border-white/15 p-4 space-y-2 backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Inject Test LoRa Packet → Pi Backend (/api/telemetry)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRawPacketInput("SG-NODE-05,8.4310,76.8890,BOAT_DAMAGE_SUSPECTED,CUR,118,3.79,-85")
                  }
                  className="nest-mono text-[11px] text-[#f47a87] hover:underline"
                >
                  Load CSV Sample
                </button>
              </div>
              <textarea
                rows={2}
                value={rawPacketInput}
                onChange={(e) => setRawPacketInput(e.target.value)}
                className="w-full rounded-xl bg-[#0b0b0b] border border-[#262626] p-2.5 text-xs nest-mono text-white"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-white/65">
                  {bridgeFeedback ?? "Persists to Raspberry Pi store & pushes SSE"}
                </span>
                <button
                  type="button"
                  onClick={handleInjectRaw}
                  className="nest-btn nest-btn-light px-3.5 py-2 text-xs shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Ingest Packet
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
