import { NextResponse } from "next/server";
import { updateAlertStatusOnPi } from "@/lib/piStore";
import type { RescueStatus } from "@/types/telemetry";

export async function POST(request: Request) {
  const token = process.env.SHORE_GUIDE_API_TOKEN;
  if (!token || request.headers.get("authorization") !== "Bearer " + token) {
    return new Response(JSON.stringify({ok:false,error:"Unauthorized"}), {status:401,headers:{"Content-Type":"application/json"}});
  }

  try {
    const body = (await request.json()) as {
      alertId?: string;
      status?: RescueStatus;
      operatorNote?: string;
    };

    if (
      !body.alertId ||
      (body.status !== "ACTIVE" &&
        body.status !== "ACKNOWLEDGED" &&
        body.status !== "RESCUED")
    ) {
      return NextResponse.json(
        { ok: false, error: "Expected alertId and valid RescueStatus" },
        { status: 400 }
      );
    }

    const snapshot = updateAlertStatusOnPi(
      body.alertId,
      body.status,
      body.operatorNote
    );
    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed request payload" },
      { status: 400 }
    );
  }
}
