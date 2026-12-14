import { cloudDemo, requireCloudOperator } from "@/lib/cloudAccess";
import { NextResponse } from "next/server";
import { ensurePiDriftLoop, getPiSnapshot } from "@/lib/piStore";

export async function GET(request: Request) {
  const denied=requireCloudOperator(request); if (denied) return denied;
  ensurePiDriftLoop();
  return NextResponse.json({
    ok: true,
    ...getPiSnapshot(),
  });
}
