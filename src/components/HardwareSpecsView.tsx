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
import { NestAuroraBackground } from "@/components/NestAuroraBackground";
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
      {/* Critical Hardware Protection (Crimson Aurora Panel) */}
      <div className="nest-aurora-panel border border-[#ea2845]/35 p-6 space-y-4">
        <NestAuroraBackground />
        <div className="relative z-10 space-y-3">
          <div className="nest-eyebrow text-[#f47a87] flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[#ea2845]" />
            <span>{"{ CRITICAL HARDWARE PROTECTION & ERRATA }"}</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-black/65 border border-white/15 backdrop-blur">
              <strong className="text-[#ea2845] block mb-1 nest-mono">
                SX1278 LoRa: 3.3V ONLY
              </strong>
              <span className="text-white/80">
                Never connect VCC to 5V. Power solely from the ESP32 regulated 3.3V rail.
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/65 border border-white/15 backdrop-blur">
              <strong className="text-[#fbbf24] block mb-1 nest-mono">
                Buzzer Pin Fix: GPIO26
              </strong>
              <span className="text-white/80">
                Corrected from input-only GPIO36 in early schematic drafts; buzzer drives from GPIO26.
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/65 border border-white/15 backdrop-blur">
              <strong className="text-white block mb-1 nest-mono">
                MT3608 Pre-Trim to 5.0V
              </strong>
              <span className="text-white/80">
                Verify 5.0V output with a multimeter before connecting ESP32 VIN to the 3.7V boost stage.
              </span>
            </div>
            <div className="p-3.5 rounded-2xl bg-black/65 border border-white/15 backdrop-blur">
              <strong className="text-white block mb-1 nest-mono">
                Antenna &amp; Compass Hygiene
              </strong>
              <span className="text-white/80">
                Attach SX1278 antenna before TX, and calibrate QMC5883L away from battery &amp; buzzer magnets.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 08 Enterprise-Style Dual-Unit Hardware Grid */}
      <section className="rounded-[28px] border border-white/15 bg-[#0b0b0b] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="nest-eyebrow">
              {"{ HARDWARE ARCHITECTURE }"}
              <span className="nest-cursor">_</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-medium text-white">
              Boat-mounted ESP32 Node &amp; Raspberry Pi Shore Station
            </h2>
          </div>

          <div className="flex gap-2">
            {(
              [
                { idx: 0, label: "Boat-mounted Unit" },
                { idx: 1, label: "Shore & Pi Controller" },
              ] as const
            ).map((t) => (
              <button
                key={t.idx}
                type="button"
                onClick={() => setActiveArchPanel(t.idx)}
                className={`nest-btn px-4 py-2 text-xs ${
                  activeArchPanel === t.idx ? "nest-btn-light" : "nest-btn-dark"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {activeArchPanel === 0 ? (
          <div className="grid md:grid-cols-3 border border-white/15 rounded-[20px] overflow-hidden divide-y md:divide-y-0 md:divide-x divide-white/15">
            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                Power Stage
              </div>
              <div className="text-base font-semibold text-white">
                3.7V Li-ion → TP4056 → MT3608
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                Boosted to trimmed 5.0V for ESP32 VIN; onboard regulator supplies 3.3V to sensors &amp; SX1278 LoRa.
              </p>
            </div>

            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                UART2 + Shared I2C Bus
              </div>
              <div className="text-base font-semibold text-white">
                NEO-6M, QMC5883L, MPU6050, OLED
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                GPS on RX2=GPIO16 / TX2=GPIO17. Compass (0x0D), IMU (0x68), and 0.96&quot; OLED (0x3C) share SDA=21, SCL=22.
              </p>
            </div>

            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                LoRa SPI &amp; Alert I/O
              </div>
              <div className="text-base font-semibold text-white">
                SX1278 (3.3V!) + SOS / Buzzer
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                SPI SCK=18, MISO=19, MOSI=23, SS=5, RST=4, DIO0=27. SOS GPIO32→GND, Buzzer GPIO26, LED GPIO25.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-3 border border-white/15 rounded-[20px] overflow-hidden divide-y md:divide-y-0 md:divide-x divide-white/15">
            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                RF Receiver Front-End
              </div>
              <div className="text-base font-semibold text-white">
                Elevated Antenna + SX1278
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                433 MHz LoRa receiver strictly on 3.3V rail, connected via VSPI to Shore ESP32 DevKit V1.
              </p>
            </div>

            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                Shore ESP32 Interface
              </div>
              <div className="text-base font-semibold text-white">
                ESP32 Receiver + Indicators
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                5V supply, local alert LED (GPIO25) &amp; audible buzzer (GPIO26); streams LoRa payloads over USB UART0.
              </p>
            </div>

            <div className="p-6 bg-[#0e0e0e] space-y-2">
              <div className="nest-mono text-[11px] uppercase text-[#ea2845]">
                Raspberry Pi Controller
              </div>
              <div className="text-base font-semibold text-white">
                Node.js Backend + Python Bridge
              </div>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                Reads <code className="text-[#f47a87]">/dev/ttyUSB0</code> @ 115200 baud, serves this dashboard on port 3000, persists alerts &amp; streams SSE.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Searchable Pinout Reference */}
      <div className="nest-card-border">
        <div className="nest-card-surface">
          <div className="p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-[#ea2845]" />
                Searchable Pinout &amp; Bus Reference
              </h3>
              <p className="nest-mono text-xs text-white/55 mt-0.5">
                Filter by Boat-mounted Unit, Shore Station / Raspberry Pi, bus protocol, or any GPIO pin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search GPIO21, SX1278, Pi..."
                  className="pl-8 pr-3 py-1.5 rounded-full bg-[#141414] border border-white/15 text-xs text-white placeholder:text-white/40 w-56"
                />
              </div>

              <select
                aria-label="Filter by unit"
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value as "ALL" | UnitScope)}
                className="nest-mono bg-[#141414] border border-white/15 rounded-full px-3 py-1.5 text-xs text-white"
              >
                <option value="ALL">All Units</option>
                <option value="Boat-mounted Unit">Boat-mounted Unit</option>
                <option value="Shore Station">Shore &amp; Pi Station</option>
              </select>

              <select
                aria-label="Filter by bus"
                value={busFilter}
                onChange={(e) => setBusFilter(e.target.value as "ALL" | BusCategory)}
                className="nest-mono bg-[#141414] border border-white/15 rounded-full px-3 py-1.5 text-xs text-white"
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

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#141414] text-white/55 nest-mono uppercase text-[11px] border-b border-white/10">
                <tr>
                  <th className="p-4">Unit &amp; Component</th>
                  <th className="p-4">Bus / Supply</th>
                  <th className="p-4">Pin Mapping</th>
                  <th className="p-4">Engineering Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredPinouts.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.03] align-top">
                    <td className="p-4 min-w-[190px]">
                      <span className="nest-mono text-[10px] uppercase text-[#ea2845] block">
                        {item.unit}
                      </span>
                      <div className="font-bold text-white text-sm mt-0.5">
                        {item.component}
                      </div>
                      <div className="text-white/55 mt-0.5">{item.role}</div>
                    </td>

                    <td className="p-4 whitespace-nowrap">
                      <span className="nest-mono inline-block px-2.5 py-0.5 rounded-full bg-white/5 border border-white/15 text-white">
                        {item.bus}
                      </span>
                      <div
                        className={`mt-1.5 nest-mono text-[11px] font-semibold ${
                          item.is3v3Critical ? "text-[#ea2845]" : "text-white/60"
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
                            <span className="text-white/60">{pin.signal}:</span>
                            <code className="px-2 py-0.5 rounded bg-[#181818] border border-white/10 nest-mono text-[#ffa657]">
                              {pin.esp32Pin}
                            </code>
                            {pin.note && (
                              <span className="text-[11px] text-white/50">
                                ({pin.note})
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </td>

                    <td className="p-4 text-white/65 max-w-xs leading-relaxed">
                      {item.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Checklist + BOM + Planned Test Protocol */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 nest-card-border">
          <div className="nest-card-surface p-6 space-y-4 h-full">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#ea2845]" />
                  Pre-Power-On Safety Checklist
                </h3>
                <p className="nest-mono text-xs text-white/55 mt-0.5">
                  {completedChecks} / {PRE_POWER_CHECKLIST.length} checks verified
                </p>
              </div>
              <button
                type="button"
                onClick={resetChecklist}
                className="nest-btn nest-btn-dark px-3 py-1.5 text-xs"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>

            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#ea2845] transition-all duration-300"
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
                        ? "bg-[#22c55e]/10 border-[#22c55e]/40"
                        : chk.critical
                          ? "bg-[#141414] border-[#ea2845]/45 hover:border-[#ea2845]"
                          : "bg-[#141414] border-white/10 hover:border-white/25"
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                    ) : (
                      <Square
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          chk.critical ? "text-[#ea2845]" : "text-white/50"
                        }`}
                      />
                    )}
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-white flex flex-wrap items-center gap-1.5">
                        <span className={checked ? "line-through text-white/50" : ""}>
                          {chk.title}
                        </span>
                        {chk.critical && !checked && (
                          <span className="nest-mono text-[10px] px-2 py-0.2 rounded-full bg-[#ea2845] text-white">
                            CRITICAL
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-white/60">{chk.detail}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="nest-card-border">
            <div className="nest-card-surface p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#ea2845]" />
                  Phase 1 Prototype Budget (~₹5,000 Setup)
                </h3>
                <span className="nest-mono text-xs px-3 py-1 rounded-full bg-[#ea2845] text-white font-bold">
                  Est. Total: ₹{totalBomCost.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-white/50 nest-mono border-b border-white/10 text-[11px] uppercase">
                    <tr>
                      <th className="py-2.5 pr-3">Component</th>
                      <th className="py-2.5 px-2">Qty</th>
                      <th className="py-2.5 px-2">Unit</th>
                      <th className="py-2.5 pl-2 text-right">Est. Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {PROTOTYPE_BOM.map((b) => (
                      <tr key={b.component}>
                        <td className="py-2.5 pr-3 font-medium text-white">
                          {b.component}
                          <span className="block text-[10px] text-white/55 font-normal">
                            {b.notes}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 nest-mono text-white/65">{b.qty}</td>
                        <td className="py-2.5 px-2 text-white/65">{b.unit}</td>
                        <td className="py-2.5 pl-2 text-right nest-mono text-white">
                          ₹{b.estCostInr}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="nest-card-border">
            <div className="nest-card-surface p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#ea2845]" />
                    Phase 1 Planned Test Protocol &amp; Record Fields
                  </h3>
                  <p className="text-[11px] text-white/55">
                    Experimental sea-trial metrics are planned and marked to be verified during field testing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportTests}
                  className="nest-btn nest-btn-light px-3.5 py-2 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-white/50 nest-mono border-b border-white/10 text-[11px] uppercase">
                    <tr>
                      <th className="py-2.5 pr-2">ID</th>
                      <th className="py-2.5 px-2">Test Scenario</th>
                      <th className="py-2.5 px-2">Target Metric</th>
                      <th className="py-2.5 pl-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {testRows.map((row) => (
                      <tr key={row.testId}>
                        <td className="py-2.5 pr-2 nest-mono font-semibold text-[#ea2845]">
                          {row.testId}
                        </td>
                        <td className="py-2.5 px-2 text-white">
                          <span className="font-medium block">{row.scenario}</span>
                          <span className="text-[10px] text-white/55">{row.phase}</span>
                        </td>
                        <td className="py-2.5 px-2 text-white/65">{row.targetMetric}</td>
                        <td className="py-2.5 pl-2">
                          <span className="nest-mono inline-block px-2.5 py-0.5 rounded-full text-[10px] bg-[#f59e0b]/15 text-[#fbbf24] border border-[#f59e0b]/35 whitespace-nowrap">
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
                className="pt-3 border-t border-white/10 flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={newTestScenario}
                  onChange={(e) => setNewTestScenario(e.target.value)}
                  placeholder="Add planned test scenario (e.g., Vizhinjam 3 km RSSI)"
                  className="flex-1 min-w-[200px] bg-[#141414] border border-white/15 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-white/40"
                />
                <input
                  type="text"
                  value={newTestMetric}
                  onChange={(e) => setNewTestMetric(e.target.value)}
                  placeholder="Target metric"
                  className="w-44 bg-[#141414] border border-white/15 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-white/40"
                />
                <button type="submit" className="nest-btn nest-btn-crimson px-4 py-2 text-xs">
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
