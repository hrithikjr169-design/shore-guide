import { NextResponse } from "next/server";
import { updateAlertStatusOnPi } from "@/lib/piStore";
import type { RescueStatus } from "@/types/telemetry";

export async function POST(request: Request) {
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
