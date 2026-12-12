import { NextResponse } from "next/server";
import { parseIncomingLine } from "@/lib/packetParser";
import {
  ensurePiDriftLoop,
  getPiSnapshot,
  ingestTelemetryPacket,
} from "@/lib/piStore";
import type { IncomingTelemetryPacket } from "@/types/telemetry";

export async function GET() {
  ensurePiDriftLoop();
  const snap = getPiSnapshot();
  return NextResponse.json({
    ok: true,
    controller: snap.controller,
    unitsCount: snap.units.length,
    activeAlerts: snap.alerts.filter((a) => a.status === "ACTIVE").length,
    hint: "POST JSON telemetry or { raw: 'SG-NODE-01,8.4465,76.8985,SOS,CUR,42,3.92,-76' } from the Raspberry Pi serial bridge.",
  });
}

export async function POST(request: Request) {
  try {
    ensurePiDriftLoop();
    const body = (await request.json()) as Record<string, unknown>;
    let parsed: IncomingTelemetryPacket | null = null;

    if (typeof body.raw === "string") {
      parsed = parseIncomingLine(body.raw, "Raspberry Pi Serial Bridge");
    } else if (typeof body.id === "string") {
      parsed = parseIncomingLine(JSON.stringify(body), "Raspberry Pi HTTP Bridge");
    }

    if (!parsed) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid telemetry payload. Expected { id, lat, lon, ... } or { raw: '<csv/pipe/json>' }.",
        },
        { status: 400 }
      );
    }

    const snapshot = ingestTelemetryPacket(parsed);
    return NextResponse.json({ ok: true, packet: parsed, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed JSON body" },
      { status: 400 }
    );
  }
}
