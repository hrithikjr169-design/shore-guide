"use client";

import { useEffect, useRef } from "react";

/**
 * Interactive crimson aurora & subtle dark film grain overlay.
 * Uses pure CSS crimson gradients on the parent container plus an interactive
 * pointer-following crimson glow and dark noise canvas (no premultiplied WebGL2 artifacts).
 */
export function NestAuroraBackground() {
  const glowRef = useRef<HTMLDivElement | null>(null);
  const grainRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Generate subtle dark film grain matching NestJS 01/Background.jsx (c = 0..20)
    if (grainRef.current) {
      const n = document.createElement("canvas");
      n.width = 200;
      n.height = 200;
      const ctx = n.getContext("2d");
      if (ctx) {
        const data = ctx.createImageData(200, 200);
        for (let i = 0; i < data.data.length; i += 4) {
          const v = Math.floor(Math.random() * 28);
          data.data[i] = v;
          data.data[i + 1] = v;
          data.data[i + 2] = v;
          data.data[i + 3] = Math.random() < 0.65 ? 255 : 0;
        }
        ctx.putImageData(data, 0, 0);
        grainRef.current.style.backgroundImage = `url(${n.toDataURL()})`;
      }
    }

    const move = (e: MouseEvent) => {
      const el = glowRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      el.style.background = `radial-gradient(560px circle at ${x}px ${y}px, rgba(234, 40, 69, 0.22), transparent 65%)`;
    };

    window.addEventListener("mousemove", move, { passive: true });
    return () => {
      window.removeEventListener("mousemove", move);
    };
  }, []);

  return (
    <>
      <div
        ref={glowRef}
        className="absolute inset-0 pointer-events-none transition-[background] duration-150"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none opacity-25"
        aria-hidden="true"
      >
        <div
          ref={grainRef}
          className="absolute inset-[-200px] bg-repeat"
          style={{
            animation: "nest-noise-shift 1.25s steps(5) infinite",
            willChange: "transform",
          }}
        />
      </div>
    </>
  );
}
