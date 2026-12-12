"use client";

import dynamic from "next/dynamic";
import type { FishermanUnit } from "@/types/telemetry";

interface ShoreMapProps {
  units: FishermanUnit[];
  selectedUnitId: string;
  onSelectUnit: (id: string) => void;
  nowMs: number;
}

const LeafletShoreMapInner = dynamic(
  () => import("@/components/LeafletShoreMapInner"),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-border bg-card h-[520px] flex items-center justify-center text-xs text-muted">
        Initializing Leaflet / OpenStreetMap Shore Map...
      </div>
    ),
  }
);

export function ShoreMap(props: ShoreMapProps) {
  return <LeafletShoreMapInner {...props} />;
}
