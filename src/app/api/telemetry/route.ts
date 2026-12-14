import { cloudDemo, requireCloudOperator } from "@/lib/cloudAccess";
import { timingSafeEqual } from "node:crypto";
import { liveStation } from "@/lib/piStore";
import { NextResponse } from "next/server";
import { parseIncomingLine } from "@/lib/packetParser";
import {
  ensurePiDriftLoop,
  getPiSnapshot,
  ingestTelemetryPacket,
} from "@/lib/piStore";
import type { IncomingTelemetryPacket } from "@/types/telemetry";

export async function GET(request: Request) {
  const denied=requireCloudOperator(request); if (denied) return denied;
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
  // Live radio data must stay on the Pi; cloud demo accepts no device ingress.
  if (cloudDemo) return NextResponse.json({ok:false,error:"Use the Raspberry Pi station for hardware telemetry"},{status:403});
  try {
    if (liveStation) {
      const key = process.env.SHORE_GUIDE_INGEST_TOKEN;
      const supplied = request.headers.get("authorization") ?? "";
      const expected = `Bearer ${key ?? ""}`;
      if (!key || Buffer.byteLength(supplied) !== Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) return NextResponse.json({ok:false,error:"Unauthorized"}, {status:401});
    }
    ensurePiDriftLoop();
    const body = (await request.json()) as Record<string, unknown>;
    let parsed: IncomingTelemetryPacket | null = null;

    if (typeof body.raw === "string") {
      parsed = parseIncomingLine(body.raw, "Raspberry Pi Serial Bridge");
    } else if (typeof body.id === "string" || typeof body.deviceId === "string") {
      parsed = parseIncomingLine(JSON.stringify(body), "Raspberry Pi HTTP Bridge");
    }

    if (!parsed || (liveStation && (parsed.id.length > 128 || (parsed.lat !== undefined && (!Number.isFinite(parsed.lat) || Math.abs(parsed.lat) > 90)) || (parsed.lon !== undefined && (!Number.isFinite(parsed.lon) || Math.abs(parsed.lon) > 180))))) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid telemetry payload. Expected { id, lat, lon, ... } or { raw: '<csv/pipe/json>' }.",
        },
        { status: 400 }
      );
    }

    const receipt = typeof body.packetId === "string" && /^[a-f0-9-]{36}$/.test(body.packetId) && typeof body.receivedAt === "number" && Number.isSafeInteger(body.receivedAt) && body.receivedAt > 0 && body.receivedAt <= Date.now() + 60000 ? {id:body.packetId,ts:body.receivedAt} : undefined;
    if (liveStation && !receipt) return NextResponse.json({ok:false,error:"Bridge receipt required"}, {status:400});
    if (liveStation && (parsed.lat === undefined) !== (parsed.lon === undefined)) return NextResponse.json({ok:false,error:"Incomplete coordinate pair"}, {status:400});
    if (liveStation && parsed.heading !== undefined && (!Number.isFinite(parsed.heading) || parsed.heading < 0 || parsed.heading >= 360)) return NextResponse.json({ok:false,error:"Invalid course"}, {status:400});
    if (liveStation && parsed.speedKnots !== undefined && (!Number.isFinite(parsed.speedKnots) || parsed.speedKnots < 0)) return NextResponse.json({ok:false,error:"Invalid speed"}, {status:400});
    let snapshot;
    try { snapshot = ingestTelemetryPacket(parsed, receipt); } catch { return NextResponse.json({ok:false,error:"Station storage unavailable"}, {status:503}); }
    if (liveStation && !snapshot.controller.persistenceEnabled) return NextResponse.json({ok:false,error:"State persistence failed"}, {status:503});
    return NextResponse.json({ ok: true, packet: parsed, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed JSON body" },
      { status: 400 }
    );
  }
}
