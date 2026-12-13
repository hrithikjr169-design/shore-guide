"use client";

import React, { useState } from "react";
import {
  Anchor,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  Layers,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { NestAuroraBackground } from "@/components/NestAuroraBackground";
import { NestRingCanvas } from "@/components/NestRingCanvas";
import {
  PROJECT_METADATA,
  SIX_STAGE_FLOW,
  SYSTEM_COMPARISON,
} from "@/data/project";

interface ProjectOverviewViewProps {
  onNavigateTab?: (tab: "MAP" | "SIMULATOR" | "HARDWARE") => void;
}

export function ProjectOverviewView({
  onNavigateTab,
}: ProjectOverviewViewProps) {
  const [activeStage, setActiveStage] = useState(1);
  const currentStage =
    SIX_STAGE_FLOW.find((s) => s.stage === activeStage) ?? SIX_STAGE_FLOW[0];

  return (
    <div className="space-y-8">
      {/* Section 11 Crimson Aurora Impact Panel for Phase 1 Status */}
      <div className="nest-aurora-panel border border-white/15 p-6 sm:p-10">
        <NestAuroraBackground />
        <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="nest-eyebrow flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-[#ea2845]" />
              <span>{"{ " + PROJECT_METADATA.phaseBadge + " }"}</span>
              <span className="nest-cursor">_</span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-medium text-white leading-[1.1] tracking-tight">
              Designed for lives at sea. Engineered on open hardware.
            </h2>
            <p className="nest-mono text-xs sm:text-sm text-white/80 leading-relaxed pt-2">
              Phase 1 defines the boat-mounted &amp; shore hardware architecture, Haversine/turn-angle navigation firmware, MPU6050/GPIO32 alert FSM, and Raspberry Pi monitoring protocol. Experimental sea trials are planned and marked to be verified.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigateTab?.("MAP")}
                className="nest-btn nest-btn-light px-5 py-3 text-xs"
              >
                Open Live Pi Tracker
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab?.("HARDWARE")}
                className="nest-btn nest-btn-dark px-5 py-3 text-xs"
              >
                Hardware Pinouts &amp; BOM
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 lg:pl-8 space-y-6">
            <div>
              <div className="text-5xl sm:text-7xl font-medium text-white tracking-tight">
                ~₹5,000
              </div>
              <div className="nest-mono text-xs text-white/65 mt-1">
                Estimated prototype setup cost (Boat + Shore Node)
              </div>
            </div>

            <div className="flex flex-wrap gap-10">
              <div>
                <div className="text-3xl sm:text-4xl font-medium text-white">
                  6 Stages
                </div>
                <div className="nest-mono text-xs text-white/65 mt-1">
                  Acquisition → Coordination
                </div>
              </div>
              <div>
                <div className="text-3xl sm:text-4xl font-medium text-white">
                  433 MHz
                </div>
                <div className="nest-mono text-xs text-white/65 mt-1">
                  SX1278 LoRa (3.3V ONLY)
                </div>
              </div>
              <div>
                <div className="text-3xl sm:text-4xl font-medium text-white">
                  Pending
                </div>
                <div className="nest-mono text-xs text-[#f47a87] mt-1">
                  Sea trials to be verified
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 05/09 Framed 6-Stage System Working Flow */}
      <section className="relative">
        <div className="nest-ambient-crimson" />
        <div className="nest-window-outer">
          <div className="nest-window-shell p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="nest-eyebrow flex items-center gap-2 mb-2">
                  <Layers className="w-3.5 h-3.5 text-[#ea2845]" />
                  <span>{"{ END-TO-END RESCUE PIPELINE }"}</span>
                  <span className="nest-cursor">_</span>
                </div>
                <h3 className="text-2xl sm:text-4xl font-medium text-white">
                  6-Stage System Working Flow
                </h3>
              </div>
              <p className="nest-mono text-xs text-white/60 max-w-md">
                Click any stage from boat sensor acquisition to Raspberry Pi shore coordination to inspect inputs, processing, and outputs.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {SIX_STAGE_FLOW.map((stage) => {
                const isActive = stage.stage === activeStage;
                return (
                  <button
                    key={stage.stage}
                    type="button"
                    onClick={() => setActiveStage(stage.stage)}
                    className={`p-3.5 rounded-2xl border text-left transition-all ${
                      isActive
                        ? "bg-white text-[#050303] border-white"
                        : "bg-[#181818] border-white/15 text-white/70 hover:border-white/35 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between nest-mono text-[10px] mb-1">
                      <span
                        className={
                          isActive ? "text-[#ea2845] font-bold" : "text-[#f47a87]"
                        }
                      >
                        STAGE 0{stage.stage}
                      </span>
                      {stage.stage < 6 && (
                        <ArrowRight className="w-3 h-3 opacity-60 hidden lg:block" />
                      )}
                    </div>
                    <div className="text-xs font-semibold">{stage.shortTitle}</div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-[#181818] border border-white/10 p-5 grid md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-5 space-y-2">
                <span className="nest-mono text-[11px] text-[#ea2845] uppercase">
                  Stage {currentStage.stage} — {currentStage.title}
                </span>
                <p className="text-xs sm:text-sm text-white leading-relaxed">
                  {currentStage.summary}
                </p>
                <div className="pt-2 text-xs text-white/65">
                  <strong className="text-white">Processing: </strong>
                  {currentStage.processing}
                </div>
              </div>

              <div className="md:col-span-3 space-y-2">
                <div className="nest-mono text-[10px] uppercase text-white/50">
                  Stage Inputs
                </div>
                <ul className="space-y-1.5 text-xs text-white/90">
                  {currentStage.inputs.map((inp) => (
                    <li key={inp} className="flex items-start gap-2">
                      <span className="text-[#ea2845]">•</span>
                      <span>{inp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="md:col-span-4 space-y-2">
                <div className="nest-mono text-[10px] uppercase text-white/50">
                  Stage Outputs
                </div>
                <ul className="space-y-1.5 text-xs text-white/90">
                  {currentStage.outputs.map((out) => (
                    <li key={out} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#22c55e] shrink-0 mt-0.5" />
                      <span>{out}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 08 Enterprise Grid: Engineering Challenges & Future Enhancements */}
      <section className="space-y-6">
        <div className="grid lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-7 space-y-2">
            <div className="nest-eyebrow">
              {"{ FIELD CHALLENGES & ROADMAP }"}
              <span className="nest-cursor">_</span>
            </div>
            <h3 className="text-3xl sm:text-4xl font-medium text-white">
              Engineering constraints &amp; Phase 2 enhancements
            </h3>
          </div>
          <p className="lg:col-span-5 nest-mono text-xs text-white/65 leading-relaxed">
            Marine deployments demand corrosion sealing, Fresnel clearance over waves, and strict power management within the ~₹5,000 prototype target.
          </p>
        </div>

        <div className="grid md:grid-cols-2 border border-white/15 rounded-[20px] overflow-hidden">
          {PROJECT_METADATA.challenges.map((c, idx) => (
            <div
              key={c.title}
              className={`p-6 sm:p-8 bg-[#0b0b0b] border-white/15 ${
                idx >= 2 ? "border-t" : ""
              } ${idx % 2 === 1 ? "md:border-l" : ""} ${
                idx === 1 ? "border-t md:border-t-0" : ""
              }`}
            >
              <ShieldAlert className="w-6 h-6 text-[#ea2845] mb-4" />
              <h4 className="text-lg font-medium text-white mb-2">{c.title}</h4>
              <p className="nest-mono text-xs text-white/65 leading-relaxed">
                {c.detail}
              </p>
            </div>
          ))}
        </div>

        <div className="nest-card-border">
          <div className="nest-card-surface p-6 space-y-3">
            <div className="nest-mono text-xs uppercase text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#ea2845]" />
              Planned Future Enhancements (Phase 2 &amp; Beyond)
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {PROJECT_METADATA.futureScope.map((item, idx) => (
                <div
                  key={item}
                  className="p-3.5 rounded-2xl bg-[#141414] border border-white/10 flex items-start gap-2.5 text-xs text-white/85"
                >
                  <span className="nest-mono px-2 py-0.5 rounded-full bg-[#ea2845] text-white text-[10px] shrink-0">
                    0{idx + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Matrix */}
      <div className="nest-card-border">
        <div className="nest-card-surface overflow-hidden">
          <div className="p-5 border-b border-white/10">
            <h3 className="text-xl font-semibold text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#ea2845]" />
              Comparison vs. Existing Marine Safety Systems
            </h3>
            <p className="nest-mono text-xs text-white/55 mt-0.5">
              Bridging the gap for individual fishermen separated from vessels beyond mobile network range.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#141414] text-white/55 nest-mono uppercase text-[11px] border-b border-white/10">
                <tr>
                  <th className="p-4">System / Technology</th>
                  <th className="p-4">Individual Wearable</th>
                  <th className="p-4">Offshore Link</th>
                  <th className="p-4">Est. Cost</th>
                  <th className="p-4">Auto Emergency Detection</th>
                  <th className="p-4">Shore OLED Aid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {SYSTEM_COMPARISON.map((row, idx) => (
                  <tr
                    key={row.technology}
                    className={
                      idx === 0
                        ? "bg-[#ea2845]/[0.12] font-medium"
                        : "hover:bg-white/[0.03]"
                    }
                  >
                    <td className="p-4 text-white font-bold">{row.technology}</td>
                    <td className="p-4 text-white/70">{row.individualWearable}</td>
                    <td className="p-4 text-white/70">{row.offshoreCoverage}</td>
                    <td className="p-4 nest-mono text-white">{row.approxCost}</td>
                    <td className="p-4 text-white/70">{row.autoFallImmobility}</td>
                    <td className="p-4 text-white/70">{row.shoreDirectionAid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section 12 WebGL Crimson Ring Spotlight: Institution, Team & Mentors */}
      <section className="relative overflow-hidden rounded-[32px] border border-white/15 bg-[#050303] p-6 sm:p-10 space-y-8">
        <NestRingCanvas />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-6">
          <div>
            <div className="nest-eyebrow mb-2">
              {"{ INSTITUTION & TEAM CREDITS }"}
              <span className="nest-cursor">_</span>
            </div>
            <h3 className="text-3xl sm:text-4xl font-medium text-white flex items-center gap-2.5">
              <GraduationCap className="w-7 h-7 text-[#ea2845]" />
              Built for teams that can&apos;t afford missed alerts
            </h3>
            <p className="text-xs sm:text-sm text-white/70 mt-2">
              {PROJECT_METADATA.department} • {PROJECT_METADATA.college}
            </p>
            <p className="nest-mono text-xs text-[#f47a87] mt-1">
              Affiliated with {PROJECT_METADATA.university} ({PROJECT_METADATA.academicYear})
            </p>
          </div>
          <span className="nest-mono inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 border border-white/15 text-white text-xs">
            <Anchor className="w-4 h-4 text-[#ea2845]" />
            Final-Year B.Tech ECE
          </span>
        </div>

        <div className="relative z-10 grid md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="nest-mono text-xs uppercase text-white/60 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#ea2845]" />
              Project Team (4 Members)
            </h4>
            <div className="grid sm:grid-cols-2 gap-3">
              {PROJECT_METADATA.team.map((member) => (
                <div
                  key={member.regNo}
                  className="p-4 rounded-2xl bg-[#0e0e0e]/90 border border-white/15 backdrop-blur"
                >
                  <div className="text-sm font-bold text-white">{member.name}</div>
                  <div className="nest-mono text-[11px] text-[#ea2845] mt-0.5">
                    {member.regNo}
                  </div>
                  <div className="text-[11px] text-white/65 mt-1.5">
                    {member.focus}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="nest-mono text-xs uppercase text-white/60 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#ea2845]" />
              Faculty Guidance &amp; Department Administration
            </h4>
            <div className="space-y-2.5">
              {PROJECT_METADATA.mentors.map((mentor) => (
                <div
                  key={mentor.name}
                  className="p-4 rounded-2xl bg-[#0e0e0e]/90 border border-white/15 backdrop-blur flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{mentor.name}</div>
                    <div className="text-[11px] text-white/60">{mentor.title}</div>
                  </div>
                  <span className="nest-mono px-3 py-1 rounded-full text-[11px] bg-[#ea2845]/20 text-[#f47a87] border border-[#ea2845]/40 shrink-0">
                    {mentor.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
