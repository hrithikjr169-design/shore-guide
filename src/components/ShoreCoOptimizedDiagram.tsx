"use client";

import React, { useEffect, useRef } from "react";

const PI = Math.PI;
const rad = (a: number) => (a * PI) / 180;
const polar = (a: number, r: number): [number, number] => [
  Math.cos(rad(a)) * r,
  Math.sin(rad(a)) * r,
];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => -(Math.cos(PI * clamp(x)) - 1) / 2;

const circles = [
  {
    name: "GPS &\nCompass",
    c: polar(210, 58),
    label: polar(210, 100),
    color: "#f98461",
    stroke: "#ff714d",
    fill: 0.06,
  },
  {
    name: "LoRa &\nRaspberry Pi",
    c: polar(330, 58),
    label: polar(330, 100),
    color: "#ff0073",
    stroke: "#ff0073",
    fill: 0.06,
  },
  {
    name: "Fall IMU\n& SOS",
    c: polar(90, 58),
    label: polar(90, 98),
    color: "#ffe388",
    stroke: "#f59e0b",
    fill: 0.11,
  },
];

const arcs = [
  { ring: 0, start: 167.5, end: 252.5, label: polar(270, 150), name: "GUIDE" },
  { ring: 1, start: 287.5, end: 372.5, label: polar(30, 150), name: "COORDINATE" },
  { ring: 2, start: 47.5, end: 132.5, label: polar(150, 150), name: "ALERT" },
];

interface ShoreCoOptimizedDiagramProps {
  onNavigateTab?: (tab: "MAP" | "SIMULATOR" | "HARDWARE") => void;
}

export function ShoreCoOptimizedDiagram({
  onNavigateTab,
}: ShoreCoOptimizedDiagramProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const cellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    const section = sectionRef.current;
    const cell = cellRef.current;
    if (!c || !section || !cell) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let scale = 1;
    let cx = 0;
    let cy = 0;
    let frame = 0;
    let last = 0;
    let time = 0;
    let selected = -1;
    let hoverStart = 0;
    let interrupted = false;
    let weights = [0, 0, 0];
    let ready = false;

    const resize = () => {
      const b = section.getBoundingClientRect();
      const d = cell.getBoundingClientRect();
      width = b.width;
      height = b.height;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.max(1, width * ratio);
      c.height = Math.max(1, height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      cx = d.left - b.left + d.width / 2;
      cy = d.top - b.top + d.height / 2;
      scale = Math.min(
        d.width / 390,
        ((d.width < 0.8 * width ? height : d.height) - 40) / 380
      );
      scale = Math.max(0.55, scale);
    };

    const point = (p: [number, number]): [number, number] => [
      cx + p[0] * scale,
      cy + p[1] * scale,
    ];

    const pathCircle = (p: [number, number], r = 100) => {
      const q = point(p);
      ctx.beginPath();
      ctx.arc(q[0], q[1], r * scale, 0, PI * 2);
    };

    const drawText = (
      s: string,
      p: [number, number],
      size = 10.69,
      weight = 400,
      alpha = 1,
      mono = false,
      color = "#4d0f31"
    ) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size * scale}px ${
        mono ? "MonumentMono, monospace" : "Monument, Arial, sans-serif"
      }`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const q = point(p);
      s.split("\n").forEach((line, i, arr) =>
        ctx.fillText(
          line,
          q[0],
          q[1] + (i - (arr.length - 1) / 2) * size * scale * 1.25
        )
      );
      ctx.globalAlpha = 1;
    };

    const arcPoint = (a: (typeof arcs)[number], t: number): [number, number] => {
      const p = polar(a.start + (a.end - a.start) * t, 125);
      return [circles[a.ring].c[0] + p[0], circles[a.ring].c[1] + p[1]];
    };

    const particle = (a: (typeof arcs)[number], elapsed: number) => {
      if (elapsed < 0 || elapsed > 3500) return;
      const t = ease((elapsed - 900) / 2200);
      const alpha =
        elapsed < 300 ? ease(elapsed / 300) : 1 - ease((elapsed - 3100) / 400);
      ctx.strokeStyle = "#c70b55";
      ctx.globalAlpha = alpha * 0.6;
      ctx.lineWidth = 0.9 * scale;
      ctx.beginPath();
      const tail = Math.max(0, t - 23 / (125 * rad(85)));
      for (let i = 0; i <= 24; i++) {
        const p = point(arcPoint(a, tail + ((t - tail) * i) / 24));
        if (i) ctx.lineTo(...p);
        else ctx.moveTo(...p);
      }
      ctx.stroke();
      const pt = point(arcPoint(a, t));
      ctx.globalAlpha = alpha * 0.14;
      ctx.fillStyle = "#c70b55";
      ctx.beginPath();
      ctx.arc(
        ...pt,
        (6 + 2 * Math.sin((time / 1000) * PI * 3)) * 0.568 * scale,
        0,
        PI * 2
      );
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(...pt, 2.4 * 0.568 * scale, 0, PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const draw = (now: number) => {
      const dt = Math.min(64, now - (last || now));
      last = now;
      if (ready) time += dt;
      ctx.clearRect(0, 0, width, height);

      const tour = time >= 3700 && time < 14200 && !interrupted;
      const tourIndex = Math.floor((time - 3700) / 3500);
      const order = [2, 0, 1];
      const active = selected >= 0 ? selected : tour ? order[tourIndex] : -1;
      const approach = 1 - Math.exp(-dt / (selected >= 0 ? 180 : 380));
      weights = weights.map(
        (w, i) =>
          w +
          ((active === i
            ? tour && tourIndex === 0
              ? ease((time - 3700) / 1000)
              : 1
            : 0) -
            w) *
            approach
      );

      const intro = clamp(time / 2600);
      const angle = -260 * Math.pow(1 - intro, 4);
      const spread = 0.6 + 0.4 * ease((time - 1300) / 1300);
      const zoom = 1 + 1.15 * (1 - ease((time - 1100) / 1500));
      const renderCenters = circles.map((o) => {
        const p = o.c.map((v) => v * spread) as [number, number];
        const a = rad(angle);
        return [
          (p[0] * Math.cos(a) - p[1] * Math.sin(a)) * zoom,
          (p[0] * Math.sin(a) + p[1] * Math.cos(a)) * zoom,
        ] as [number, number];
      });
      const reveal = ease((time - 1700) / 900);
      const max = Math.max(...weights);

      ctx.save();
      renderCenters.forEach((p) => {
        pathCircle(p, 100 * zoom);
        ctx.clip();
      });
      circles.forEach((o, i) => {
        ctx.globalAlpha = (0.2 / (1 - o.fill - 0.1)) * weights[i] * reveal;
        ctx.fillStyle = o.color;
        ctx.fillRect(0, 0, width, height);
      });
      ctx.restore();
      ctx.globalAlpha = 1;

      circles.forEach((o, i) => {
        const w = weights[i];
        const muted = clamp(max - w);
        const p = renderCenters[i];
        pathCircle(p, 100 * zoom);
        ctx.fillStyle = o.color;
        ctx.globalAlpha =
          reveal * (o.fill * (1 - muted) * (1 - w) + w * (o.fill + 0.1));
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = muted > 0.01 ? "#bdb6af" : o.stroke;
        ctx.lineWidth = 0.8 * scale;
        if (w < 0.99 && muted < 0.99) {
          ctx.setLineDash([2.35 * 0.568 * scale, 2.35 * 0.568 * scale]);
          ctx.lineDashOffset =
            (time / 1000) * [3.9, -3.36, 2.6][i] * 0.568 * scale;
        }
        ctx.globalAlpha = reveal;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      });

      const labelReveal = ease((time - 200) / 1200);
      circles.forEach((o, i) =>
        drawText(
          o.name,
          o.label,
          10.69,
          weights[i] > 0.5 ? 700 : 400,
          labelReveal * (1 - 0.55 * clamp(max - weights[i]))
        )
      );
      drawText("SHORE GUIDE\nRescue Core", [0, 0], 10.4, 700, labelReveal);

      const overlaps = [
        {
          pair: [0, 1],
          pos: [0, -67.6] as [number, number],
          label: "Current & stored\nGPS coordinates",
        },
        {
          pair: [0, 2],
          pos: [-60.3, 40] as [number, number],
          label: "OLED arrow δ\n& local buzzer",
        },
        {
          pair: [1, 2],
          pos: [60.3, 40] as [number, number],
          label: "Priority LoRa\nSOS dispatch",
        },
      ];
      overlaps.forEach((o) =>
        drawText(
          o.label,
          o.pos,
          6.68,
          400,
          Math.max(...o.pair.map((i) => weights[i])) * labelReveal,
          true
        )
      );

      arcs.forEach((a, i) => {
        const rev = ease((time - 2420 - i * 150) / 700);
        ctx.strokeStyle = "#b3aca6";
        ctx.lineWidth = Math.max(1, 0.568 * scale);
        ctx.globalAlpha = rev;
        ctx.setLineDash([3 * 0.568 * scale, 3 * 0.568 * scale]);
        ctx.lineDashOffset = (-time / 1000) * 6 * 0.568 * scale;
        ctx.beginPath();
        for (let j = 0; j <= 60; j++) {
          const p = point(arcPoint(a, (j / 60) * rev));
          if (j) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        drawText(
          a.name,
          a.label,
          5.86,
          400,
          ease((time - 2900 - i * 150) / 450),
          true,
          weights[[1, 2, 0][i]] > 0.5 ? "#c70b55" : "#756c6e"
        );
      });

      if (tour) particle(arcs[[2, 0, 1][tourIndex]], (time - 3700) % 3500);
      if (selected >= 0) particle(arcs[selected], time - hoverStart);

      frame = requestAnimationFrame(draw);
    };

    const move = (e: PointerEvent) => {
      if (time < 3200) return;
      const b = section.getBoundingClientRect();
      const x = (e.clientX - b.left - cx) / scale;
      const y = (e.clientY - b.top - cy) / scale;
      let nearest = -1;
      let dist = 100;
      circles.forEach((o, i) => {
        const d = Math.hypot(x - o.c[0], y - o.c[1]);
        if (d < dist) {
          dist = d;
          nearest = i;
        }
      });
      if (nearest !== selected) {
        selected = nearest;
        hoverStart = time;
        if (nearest >= 0 && time < 14200) {
          interrupted = true;
          time = 14200;
          hoverStart = time;
        }
      }
      c.style.cursor = nearest >= 0 ? "pointer" : "default";
    };

    const leave = () => {
      selected = -1;
    };

    const observer = new ResizeObserver(resize);
    observer.observe(section);
    resize();
    document.fonts.ready.then(() => {
      ready = true;
    });
    frame = requestAnimationFrame(draw);
    section.addEventListener("pointermove", move);
    section.addEventListener("pointerleave", leave);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      section.removeEventListener("pointermove", move);
      section.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative w-full rounded-[24px] border border-border bg-background overflow-hidden min-h-[470px]"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Co-optimized system diagram showing GPS & Compass, MPU6050 & SOS, and LoRa & Raspberry Pi working together"
      />
      <div className="relative grid lg:grid-cols-12 gap-8 items-center min-h-[470px] p-6 sm:p-10 lg:p-14 pointer-events-none">
        <div className="lg:col-span-5 pointer-events-auto space-y-6">
          <div className="fw-mono text-xs uppercase text-accent-primary">
            Co-Optimized Rescue Architecture
          </div>
          <h3 className="fw-serif text-3xl sm:text-4xl text-foreground leading-[1.1]">
            Your shore safety system lives here
          </h3>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Built for an individual fisherman separated from a vessel: wearable GPS + compass guidance, autonomous fall &amp; immobility detection, and point-to-point SX1278 LoRa transmission to a central Raspberry Pi shore monitor (~₹5,000 prototype).
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab?.("SIMULATOR")}
              className="fw-pill fw-pill-dark h-12 px-5 text-sm"
            >
              Launch OLED Simulator →
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab?.("HARDWARE")}
              className="fw-pill fw-pill-outline h-12 px-5 text-sm"
            >
              Inspect Hardware
            </button>
          </div>
        </div>
        <div
          ref={cellRef}
          className="lg:col-span-7 min-h-[340px] sm:min-h-[390px] w-full"
        />
      </div>
    </section>
  );
}
