import { NextResponse } from "next/server";
import { ensurePiDriftLoop, getPiSnapshot } from "@/lib/piStore";

export async function GET() {
  ensurePiDriftLoop();
  return NextResponse.json({
    ok: true,
    ...getPiSnapshot(),
  });
}
