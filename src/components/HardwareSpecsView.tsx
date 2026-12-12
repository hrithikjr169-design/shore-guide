"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  CheckSquare,
  Cpu,
  Download,
  Plus,
  Radio,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Wrench,
} from "lucide-react";
import {
  BusCategory,
  HARDWARE_PINOUTS,
  PLANNED_TEST_PROTOCOL,
  PlannedTestRow,
  PRE_POWER_CHECKLIST,
  PROTOTYPE_BOM,
  UnitScope,
} from "@/data/hardware";

const CHECKLIST_STORAGE_KEY = "shore-guide-prepower-checklist-v1";

export function HardwareSpecsView() {
  const [unitFilter, setUnitFilter] = useState<"ALL" | UnitScope>("ALL");
  const [busFilter, setBusFilter] = useState<"ALL" | BusCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeArchPanel, setActiveArchPanel] = useState<0 | 1>(0);

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [testRows, setTestRows] = useState<PlannedTestRow[]>(PLANNED_TEST_PROTOCOL);
  const [newTestScenario, setNewTestScenario] = useState("");
  const [newTestMetric, setNewTestMetric] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (saved) {
        setCheckedIds(JSON.parse(saved) as Record<string, boolean>);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleChecklist = (id: string) => {
    setCheckedIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setCheckedIds({});
    try {
      window.localStorage.removeItem(CHECKLIST_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const filteredPinouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HARDWARE_PINOUTS.filter((entry) => {
      if (unitFilter !== "ALL" && entry.unit !== unitFilter) return false;
      if (busFilter !== "ALL" && entry.bus !== busFilter) return false;
      if (!q) return true;
      const haystack = [
        entry.component,
        entry.role,
        entry.bus,
        entry.voltage,
        entry.notes,
        ...entry.pins.map((p) => `${p.signal} ${p.esp32Pin} ${p.note ?? ""}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [unitFilter, busFilter, searchQuery]);

  const totalBomCost = PROTOTYPE_BOM.reduce((sum, item) => sum + item.estCostInr, 0);
  const completedChecks = PRE_POWER_CHECKLIST.filter((c) => checkedIds[c.id]).length;

  const handleAddPlannedTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTestScenario.trim()) return;
    const nextIdx = testRows.length + 1;
    setTestRows((prev) => [
      ...prev,
      {
        testId: `PT-0${nextIdx}`,
        phase: "Custom Field Log",
        scenario: newTestScenario.trim(),
        targetMetric: newTestMetric.trim() || "To be specified",
        measuredResult: "Pending verification",
        status: "Planned — To Be Verified",
      },
    ]);
    setNewTestScenario("");
    setNewTestMetric("");
  };

  const handleExportTests = () => {
    const payload = {
      project: "SHORE GUIDE – Fishermen Rescue and Safety System (Phase 1)",
      exportedAt: new Date().toISOString(),
      checklistProgress: `${completedChecks}/${PRE_POWER_CHECKLIST.length}`,
      plannedTestProtocol: testRows,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shore-guide-phase1-test-record.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Critical Hardware Safety Callout (Crimson Panel) */}
      <div className="fw-crimson-panel rounded-[24px] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-[#ffc0e7] fw-mono text-xs uppercase">
          <AlertOctagon className="w-4 h-4 shrink-0" />
          Critical Hardware Protection &amp; Schematic Errata
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#280016]/75 border border-white/15">
            <strong className="text-[#ffc0e7] block mb-1 fw-mono">
              SX1278 LoRa: 3.3V ONLY
            </strong>
            <span className="text-[#f9f7f5]/85">
              Never connect VCC to 5V. Power solely from the ESP32 regulated 3.3V rail.
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#280016]/75 border border-white/15">
            <strong className="text-[#ffc0e7] block mb-1 fw-mono">
              Buzzer Pin Fix: GPIO26
            </strong>
            <span className="text-[#f9f7f5]/85">
              Corrected from input-only GPIO36 in early schematic drafts; buzzer drives from GPIO26.
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#280016]/75 border border-white/15">
            <strong className="text-[#ffc0e7] block mb-1 fw-mono">
              MT3608 Pre-Trim to 5.0V
            </strong>
            <span className="text-[#f9f7f5]/85">
              Verify 5.0V output with a multimeter before connecting ESP32 VIN to the 3.7V boost stage.
            </span>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#280016]/75 border border-white/15">
            <strong className="text-[#ffc0e7] block mb-1 fw-mono">
              Antenna &amp; Compass Hygiene
            </strong>
            <span className="text-[#f9f7f5]/85">
              Attach SX1278 antenna before TX, and calibrate QMC5883L away from battery &amp; buzzer magnets.
            </span>
          </div>
        </div>
      </div>

      {/* Section 05-Inspired Dark #280016 Hardware Architecture Panel */}
      <section className="rounded-[24px] bg-[#280016] text-[#f9f7f5] p-6 sm:p-8 lg:p-10 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="fw-mono text-xs uppercase text-[#ffc0e7] mb-2">
              Dual-Unit Hardware Architecture
            </div>
            <h2 className="fw-serif text-3xl sm:text-4xl text-[#f9f7f5] max-w-xl">
              Wearable ESP32 Node &amp; Raspberry Pi Shore Station
            </h2>
          </div>

          <div className="flex gap-2">
            {(
              [
                { idx: 0, label: "Wearable Unit" },
                { idx: 1, label: "Shore & Pi Controller" },
              ] as const
            ).map((t) => (
              <button
                key={t.idx}
                type="button"
                onClick={() => setActiveArchPanel(t.idx)}
                className={`fw-pill h-10 px-4 text-xs ${
                  activeArchPanel === t.idx
                    ? "fw-pill-light"
                    : "bg-transparent text-[#c9c2c2] border border-[#53102f] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 border-t border-[#dfb5d0]/40 pt-6">
          <div className="lg:col-span-3 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setActiveArchPanel(0)}
              className={`text-left py-2.5 text-sm transition-colors ${
                activeArchPanel === 0
                  ? "text-[#ffc0e7] font-semibold"
                  : "text-[#c9c2c2] hover:text-white"
              }`}
            >
              01. Wearable Fisherman Unit
            </button>
            <button
              type="button"
              onClick={() => setActiveArchPanel(1)}
              className={`text-left py-2.5 text-sm transition-colors ${
                activeArchPanel === 1
                  ? "text-[#ffc0e7] font-semibold"
                  : "text-[#c9c2c2] hover:text-white"
              }`}
            >
              02. Shore Station &amp; Raspberry Pi
            </button>
          </div>

          <div className="lg:col-span-9">
            {activeArchPanel === 0 ? (
              <div className="grid sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    Power Stage
                  </div>
                  <div className="font-semibold text-white text-sm">
                    3.7V Li-ion → TP4056 → MT3608
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    Boosted to trimmed 5.0V for ESP32 VIN; onboard regulator supplies 3.3V to sensors &amp; SX1278 LoRa.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    UART2 + Shared I2C Bus
                  </div>
                  <div className="font-semibold text-white text-sm">
                    NEO-6M, QMC5883L, MPU6050, OLED
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    GPS on RX2=GPIO16 / TX2=GPIO17. Compass (0x0D), IMU (0x68), and 0.96&quot; OLED (0x3C) share SDA=21, SCL=22.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    LoRa SPI &amp; Alert I/O
                  </div>
                  <div className="font-semibold text-white text-sm">
                    SX1278 (3.3V!) + SOS / Buzzer
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    SPI SCK=18, MISO=19, MOSI=23, SS=5, RST=4, DIO0=27. SOS GPIO32→GND, Buzzer GPIO26, LED GPIO25.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-3 gap-4 text-xs">
                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    RF Receiver Front-End
                  </div>
                  <div className="font-semibold text-white text-sm">
                    Elevated Antenna + SX1278
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    433 MHz LoRa receiver strictly on 3.3V rail, connected via VSPI to Shore ESP32 DevKit V1.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    Shore ESP32 Interface
                  </div>
                  <div className="font-semibold text-white text-sm">
                    ESP32 Receiver + Indicators
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    5V supply, local alert LED (GPIO25) &amp; audible buzzer (GPIO26); streams LoRa payloads over USB UART0.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#53102f] bg-[#1e0010] p-4 space-y-2">
                  <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
                    Raspberry Pi Controller
                  </div>
                  <div className="font-semibold text-white text-sm">
                    Node.js Backend + Python Bridge
                  </div>
                  <p className="text-[#c9c2c2] leading-relaxed">
                    Reads <code className="text-[#ffc0e7]">/dev/ttyUSB0</code> @ 115200 baud, serves this dashboard on port 3000, persists alerts &amp; streams SSE.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Searchable & Filterable Pinout Table */}
      <div className="rounded-[24px] border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-background">
          <div>
            <h3 className="fw-serif text-2xl text-foreground">
              Searchable Pinout &amp; Bus Reference
            </h3>
            <p className="text-xs text-muted">
              Filter by Wearable Unit, Shore Station / Raspberry Pi, bus protocol, or any GPIO pin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search GPIO21, SX1278, Pi..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-card border border-border text-xs text-foreground placeholder:text-muted w-56"
              />
            </div>

            <select
              aria-label="Filter by unit"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value as "ALL" | UnitScope)}
              className="fw-mono bg-card border border-border rounded-full px-3 py-1.5 text-xs text-foreground"
            >
              <option value="ALL">All Units</option>
              <option value="Wearable Unit">Wearable Unit</option>
              <option value="Shore Station">Shore &amp; Pi Station</option>
            </select>

            <select
              aria-label="Filter by bus"
              value={busFilter}
              onChange={(e) => setBusFilter(e.target.value as "ALL" | BusCategory)}
              className="fw-mono bg-card border border-border rounded-full px-3 py-1.5 text-xs text-foreground"
            >
              <option value="ALL">All Buses</option>
              <option value="UART2">UART2</option>
              <option value="I2C">I2C</option>
              <option value="SPI">SPI</option>
              <option value="GPIO">GPIO</option>
              <option value="Power">Power</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto bg-background">
          <table className="w-full text-xs text-left">
            <thead className="bg-card text-muted fw-mono uppercase text-[11px] border-b border-border">
              <tr>
                <th className="p-4">Unit &amp; Component</th>
                <th className="p-4">Bus / Supply</th>
                <th className="p-4">Pin Mapping</th>
                <th className="p-4">Engineering Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPinouts.map((item) => (
                <tr key={item.id} className="hover:bg-card/60 align-top">
                  <td className="p-4 min-w-[190px]">
                    <span className="fw-mono text-[10px] uppercase text-accent-primary block">
                      {item.unit}
                    </span>
                    <div className="font-bold text-foreground text-sm mt-0.5">
                      {item.component}
                    </div>
                    <div className="text-muted mt-0.5">{item.role}</div>
                  </td>

                  <td className="p-4 whitespace-nowrap">
                    <span className="fw-mono inline-block px-2.5 py-0.5 rounded-full bg-card border border-border text-foreground">
                      {item.bus}
                    </span>
                    <div
                      className={`mt-1.5 fw-mono text-[11px] font-semibold ${
                        item.is3v3Critical ? "text-accent-primary" : "text-muted"
                      }`}
                    >
                      {item.voltage}
                    </div>
                  </td>

                  <td className="p-4 min-w-[260px]">
                    <ul className="space-y-1.5">
                      {item.pins.map((pin) => (
                        <li
                          key={`${item.id}-${pin.signal}`}
                          className="flex flex-wrap items-baseline gap-1.5"
                        >
                          <span className="text-muted">{pin.signal}:</span>
                          <code className="px-2 py-0.5 rounded-md bg-card border border-border fw-mono text-foreground">
                            {pin.esp32Pin}
                          </code>
                          {pin.note && (
                            <span className="text-[11px] text-muted">
                              ({pin.note})
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </td>

                  <td className="p-4 text-muted max-w-xs leading-relaxed">
                    {item.notes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Checklist + BOM + Planned Test Protocol */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-[24px] border border-border bg-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="fw-serif text-xl text-foreground flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-accent-primary" />
                Pre-Power-On Safety Checklist
              </h3>
              <p className="fw-mono text-xs text-muted mt-0.5">
                {completedChecks} / {PRE_POWER_CHECKLIST.length} checks verified
              </p>
            </div>
            <button
              type="button"
              onClick={resetChecklist}
              className="fw-pill fw-pill-outline h-8 px-3 text-xs"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="w-full h-1.5 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-accent-primary transition-all duration-300"
              style={{
                width: `${Math.round(
                  (completedChecks / PRE_POWER_CHECKLIST.length) * 100
                )}%`,
              }}
            />
          </div>

          <div className="space-y-2">
            {PRE_POWER_CHECKLIST.map((chk) => {
              const checked = !!checkedIds[chk.id];
              return (
                <button
                  key={chk.id}
                  type="button"
                  onClick={() => toggleChecklist(chk.id)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-colors flex items-start gap-2.5 ${
                    checked
                      ? "bg-[#20f116]/15 border-[#20f116]/45"
                      : chk.critical
                        ? "bg-background border-accent-primary/40 hover:border-accent-primary"
                        : "bg-background border-border hover:border-foreground/40"
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#14532d] shrink-0 mt-0.5" />
                  ) : (
                    <Square
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        chk.critical ? "text-accent-primary" : "text-muted"
                      }`}
                    />
                  )}
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-foreground flex flex-wrap items-center gap-1.5">
                      <span className={checked ? "line-through text-muted" : ""}>
                        {chk.title}
                      </span>
                      {chk.critical && !checked && (
                        <span className="fw-mono text-[10px] px-2 py-0.2 rounded-full bg-accent-primary text-white">
                          CRITICAL
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted">{chk.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-[24px] border border-border bg-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="fw-serif text-xl text-foreground flex items-center gap-2">
                <Wrench className="w-4 h-4 text-accent-primary" />
                Phase 1 Prototype Budget (~₹5,000 Setup)
              </h3>
              <span className="fw-mono text-xs px-3 py-1 rounded-full bg-[#280016] text-white">
                Est. Total: ₹{totalBomCost.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-muted fw-mono border-b border-border text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 pr-3">Component</th>
                    <th className="py-2.5 px-2">Qty</th>
                    <th className="py-2.5 px-2">Unit</th>
                    <th className="py-2.5 pl-2 text-right">Est. Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {PROTOTYPE_BOM.map((b) => (
                    <tr key={b.component}>
                      <td className="py-2.5 pr-3 font-medium text-foreground">
                        {b.component}
                        <span className="block text-[10px] text-muted font-normal">
                          {b.notes}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 fw-mono text-muted">{b.qty}</td>
                      <td className="py-2.5 px-2 text-muted">{b.unit}</td>
                      <td className="py-2.5 pl-2 text-right fw-mono text-foreground">
                        ₹{b.estCostInr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-[24px] border border-border bg-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="fw-serif text-xl text-foreground">
                  Phase 1 Planned Test Protocol &amp; Record Fields
                </h3>
                <p className="text-[11px] text-muted">
                  Experimental sea-trial metrics are planned and marked to be verified during field testing.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportTests}
                className="fw-pill fw-pill-outline h-9 px-3.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-muted fw-mono border-b border-border text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 pr-2">ID</th>
                    <th className="py-2.5 px-2">Test Scenario</th>
                    <th className="py-2.5 px-2">Target Metric</th>
                    <th className="py-2.5 pl-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {testRows.map((row) => (
                    <tr key={row.testId}>
                      <td className="py-2.5 pr-2 fw-mono font-semibold text-accent-primary">
                        {row.testId}
                      </td>
                      <td className="py-2.5 px-2 text-foreground">
                        <span className="font-medium block">{row.scenario}</span>
                        <span className="text-[10px] text-muted">{row.phase}</span>
                      </td>
                      <td className="py-2.5 px-2 text-muted">{row.targetMetric}</td>
                      <td className="py-2.5 pl-2">
                        <span className="fw-mono inline-block px-2.5 py-0.5 rounded-full text-[10px] bg-accent-tertiary/15 text-accent-tertiary border border-accent-tertiary/30 whitespace-nowrap">
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddPlannedTest}
              className="pt-3 border-t border-border flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={newTestScenario}
                onChange={(e) => setNewTestScenario(e.target.value)}
                placeholder="Add planned test scenario (e.g., Vizhinjam 3 km RSSI)"
                className="flex-1 min-w-[200px] bg-background border border-border rounded-full px-3.5 py-2 text-xs text-foreground placeholder:text-muted"
              />
              <input
                type="text"
                value={newTestMetric}
                onChange={(e) => setNewTestMetric(e.target.value)}
                placeholder="Target metric"
                className="w-44 bg-background border border-border rounded-full px-3.5 py-2 text-xs text-foreground placeholder:text-muted"
              />
              <button type="submit" className="fw-pill fw-pill-dark h-9 px-4 text-xs">
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
