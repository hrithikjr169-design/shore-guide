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
import { ShoreCoOptimizedDiagram } from "@/components/ShoreCoOptimizedDiagram";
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
      {/* Section 09 Sunset Gradient Framing Card for Phase 1 Scope */}
      <div className="fw-sunset-band rounded-[32px] p-4 sm:p-8">
        <div className="rounded-[24px] bg-[#f9f7f5] p-6 sm:p-10 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="fw-mono text-xs uppercase text-accent-primary flex items-center gap-2">
              <FileText className="w-4 h-4" />
              {PROJECT_METADATA.phaseBadge}
            </div>
            <h2 className="fw-serif text-3xl sm:text-4xl text-foreground leading-[1.1]">
              Phase 1 Architecture &amp; Sea-Trial Scope
            </h2>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <p className="text-sm text-foreground leading-relaxed">
              This Phase 1 project defines the complete wearable &amp; shore hardware architecture, Haversine/compass guidance firmware, MPU6050/GPIO32 safety state machine, and Raspberry Pi monitoring protocol (~₹5,000 per prototype setup). Experimental sea-trial RF range and ocean measurements are <strong>planned and marked to be verified</strong> during Phase 2 trials.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab?.("MAP")}
                className="fw-pill fw-pill-dark h-11 px-5 text-xs"
              >
                Open Live Pi Tracker →
              </button>
              <span className="fw-mono text-xs px-3.5 py-2 rounded-full bg-card border border-border text-foreground">
                Prototype Cost: ~₹5,000
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section 06 Co-Optimized Animated Diagram */}
      <ShoreCoOptimizedDiagram onNavigateTab={onNavigateTab} />

      {/* Section 05 Dark #280016 6-Stage Working Flow */}
      <section className="rounded-[24px] bg-[#280016] text-[#f9f7f5] p-6 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="fw-mono text-xs uppercase text-[#ffc0e7] mb-2 flex items-center gap-2">
              <Layers className="w-4 h-4" />
              End-to-End Rescue Pipeline
            </div>
            <h3 className="fw-serif text-3xl sm:text-4xl text-[#f9f7f5]">
              6-Stage System Working Flow
            </h3>
          </div>
          <p className="text-xs text-[#c9c2c2] max-w-md">
            Select any stage from wearable acquisition to Raspberry Pi shore coordination to inspect inputs, processing, and outputs.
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
                    ? "bg-[#f9f7f5] text-[#280016] border-[#f9f7f5]"
                    : "bg-[#1e0010] border-[#53102f] text-[#c9c2c2] hover:border-[#dfb5d0] hover:text-white"
                }`}
              >
                <div className="flex items-center justify-between fw-mono text-[10px] mb-1">
                  <span
                    className={
                      isActive ? "text-[#c70b55] font-bold" : "text-[#ffc0e7]"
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

        <div className="rounded-2xl bg-[#1e0010] border border-[#53102f] p-5 grid md:grid-cols-12 gap-5 items-start">
          <div className="md:col-span-5 space-y-2">
            <span className="fw-mono text-[11px] text-[#ffc0e7] uppercase">
              Stage {currentStage.stage} — {currentStage.title}
            </span>
            <p className="text-xs sm:text-sm text-[#f9f7f5] leading-relaxed">
              {currentStage.summary}
            </p>
            <div className="pt-2 text-xs text-[#c9c2c2]">
              <strong className="text-white">Processing: </strong>
              {currentStage.processing}
            </div>
          </div>

          <div className="md:col-span-3 space-y-2">
            <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
              Stage Inputs
            </div>
            <ul className="space-y-1.5 text-xs text-[#f9f7f5]">
              {currentStage.inputs.map((inp) => (
                <li key={inp} className="flex items-start gap-2">
                  <span className="text-[#ffc0e7]">•</span>
                  <span>{inp}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2">
            <div className="fw-mono text-[10px] uppercase text-[#ffc0e7]">
              Stage Outputs
            </div>
            <ul className="space-y-1.5 text-xs text-[#f9f7f5]">
              {currentStage.outputs.map((out) => (
                <li key={out} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#20f116] shrink-0 mt-0.5" />
                  <span>{out}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section 03 Feature Split: Challenges & Future Enhancements */}
      <section className="rounded-[24px] border border-border bg-background p-6 sm:p-10 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <div className="fw-mono text-xs uppercase text-accent-primary">
            Field Realities &amp; Roadmap
          </div>
          <h3 className="fw-serif text-3xl sm:text-4xl text-foreground leading-[1.1]">
            Engineering challenges &amp; next-phase roadmap
          </h3>
          <p className="text-sm text-muted leading-relaxed">
            Coastal deployments introduce salt spray, RF multipath over waves, and strict battery budgets within the ~₹5,000 prototype target.
          </p>

          <div className="pt-2 space-y-2.5">
            <div className="fw-mono text-xs uppercase text-foreground flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-accent-primary" />
              Planned Future Enhancements
            </div>
            <ul className="space-y-2">
              {PROJECT_METADATA.futureScope.map((item, idx) => (
                <li
                  key={item}
                  className="p-3 rounded-2xl bg-card border border-border flex items-start gap-2.5 text-xs text-foreground"
                >
                  <span className="fw-mono px-2 py-0.5 rounded-full bg-[#280016] text-white text-[10px]">
                    0{idx + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="lg:col-span-7 border-t border-border divide-y divide-border">
          {PROJECT_METADATA.challenges.map((c) => (
            <div key={c.title} className="py-5 flex items-start gap-4">
              <div className="w-9 h-9 rounded-full bg-card border border-border flex items-center justify-center shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4 text-accent-primary" />
              </div>
              <div>
                <h4 className="text-base font-bold text-foreground mb-1">
                  {c.title}
                </h4>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">
                  {c.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Comparison Matrix */}
      <div className="rounded-[24px] border border-border bg-card overflow-hidden">
        <div className="p-5 border-b border-border bg-background">
          <h3 className="fw-serif text-2xl text-foreground flex items-center gap-2">
            <Compass className="w-5 h-5 text-accent-primary" />
            Comparison vs. Existing Marine Safety Systems
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Bridging the gap for individual fishermen separated from vessels beyond mobile network range.
          </p>
        </div>

        <div className="overflow-x-auto bg-background">
          <table className="w-full text-xs text-left">
            <thead className="bg-card text-muted fw-mono uppercase text-[11px] border-b border-border">
              <tr>
                <th className="p-4">System / Technology</th>
                <th className="p-4">Individual Wearable</th>
                <th className="p-4">Offshore Link</th>
                <th className="p-4">Est. Cost</th>
                <th className="p-4">Auto Fall / Immobility</th>
                <th className="p-4">Shore OLED Aid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SYSTEM_COMPARISON.map((row, idx) => (
                <tr
                  key={row.technology}
                  className={
                    idx === 0
                      ? "bg-[#c70b55]/[0.07] font-medium"
                      : "hover:bg-card/50"
                  }
                >
                  <td className="p-4 text-foreground font-bold">
                    {row.technology}
                  </td>
                  <td className="p-4 text-muted">{row.individualWearable}</td>
                  <td className="p-4 text-muted">{row.offshoreCoverage}</td>
                  <td className="p-4 fw-mono text-foreground">{row.approxCost}</td>
                  <td className="p-4 text-muted">{row.autoFallImmobility}</td>
                  <td className="p-4 text-muted">{row.shoreDirectionAid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Institution, Team & Mentors */}
      <div className="rounded-[24px] border border-border bg-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5">
          <div>
            <h3 className="fw-serif text-2xl sm:text-3xl text-foreground flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-accent-primary" />
              Academic Institution &amp; Project Credits
            </h3>
            <p className="text-xs sm:text-sm text-muted mt-1">
              {PROJECT_METADATA.department} • {PROJECT_METADATA.college}
            </p>
            <p className="text-xs text-accent-primary font-medium mt-0.5">
              Affiliated with {PROJECT_METADATA.university} ({PROJECT_METADATA.academicYear})
            </p>
          </div>
          <span className="fw-mono inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#280016] text-white text-xs">
            <Anchor className="w-4 h-4 text-[#ffc0e7]" />
            Final-Year B.Tech ECE
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h4 className="fw-mono text-xs uppercase text-muted flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-accent-primary" />
              Project Team (4 Members)
            </h4>
            <div className="grid sm:grid-cols-2 gap-3">
              {PROJECT_METADATA.team.map((member) => (
                <div
                  key={member.regNo}
                  className="fw-sand-card !rounded-2xl p-4 bg-background"
                >
                  <div className="fw-sand-card-glow">
                    <span />
                  </div>
                  <div className="text-sm font-bold text-foreground">
                    {member.name}
                  </div>
                  <div className="fw-mono text-[11px] text-accent-primary mt-0.5">
                    {member.regNo}
                  </div>
                  <div className="text-[11px] text-muted mt-1.5">
                    {member.focus}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="fw-mono text-xs uppercase text-muted flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-accent-primary" />
              Faculty Guidance &amp; Administration
            </h4>
            <div className="space-y-2.5">
              {PROJECT_METADATA.mentors.map((mentor) => (
                <div
                  key={mentor.name}
                  className="p-4 rounded-2xl bg-background border border-border flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-foreground">
                      {mentor.name}
                    </div>
                    <div className="text-[11px] text-muted">{mentor.title}</div>
                  </div>
                  <span className="fw-mono px-3 py-1 rounded-full text-[11px] bg-[#280016] text-[#ffc0e7] shrink-0">
                    {mentor.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
