import { cloudDemo, requireCloudOperator } from "@/lib/cloudAccess";
import { timingSafeEqual } from "node:crypto";
import { liveStation, getPiSnapshot } from "@/lib/piStore";
import { NextResponse } from "next/server";
import { updateAlertStatusOnPi } from "@/lib/piStore";
import type { RescueStatus } from "@/types/telemetry";

export async function POST(request: Request) {
  const denied=requireCloudOperator(request); if (denied) return denied;
  try {
    if (liveStation) {
      const key=process.env.SHORE_GUIDE_OPERATOR_TOKEN;
      const supplied=request.headers.get("authorization")??"";
      const expected="Bearer "+(key??"");
      if (!key || Buffer.byteLength(supplied)!==Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) return NextResponse.json({ok:false,error:"Operator authentication required"},{status:401});
    }
    const body = (await request.json()) as {
      alertId?: string;
      status?: RescueStatus;
      operatorNote?: string;
    };

    if (
      typeof body.alertId !== "string" || !body.alertId || (body.operatorNote !== undefined && (typeof body.operatorNote !== "string" || body.operatorNote.length > 1000)) ||
      (body.status !== "ACTIVE" &&
        body.status !== "ACKNOWLEDGED" &&
        body.status !== "RESCUED")
    ) {
      return NextResponse.json(
        { ok: false, error: "Expected alertId and valid RescueStatus" },
        { status: 400 }
      );
    }

    if (!getPiSnapshot().alerts.some(a=>a.id===body.alertId)) return NextResponse.json({ok:false,error:"Alert not found"},{status:404});
    const snapshot = updateAlertStatusOnPi(
      body.alertId,
      body.status,
      body.operatorNote
    );
    if (liveStation && !snapshot.controller.persistenceEnabled) return NextResponse.json({ok:false,error:"Could not save alert update"},{status:503});
    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed request payload" },
      { status: 400 }
    );
  }
}
