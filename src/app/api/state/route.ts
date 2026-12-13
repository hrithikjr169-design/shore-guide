import { NextResponse } from "next/server";
import { ensurePiDriftLoop, getPiSnapshot } from "@/lib/piStore";

export async function GET(request: Request) {
  const token = process.env.SHORE_GUIDE_API_TOKEN;
  if (!token || request.headers.get("authorization") !== "Bearer " + token) {
    return new Response(JSON.stringify({ok:false,error:"Unauthorized"}), {status:401,headers:{"Content-Type":"application/json"}});
  }

  ensurePiDriftLoop();
  return NextResponse.json({
    ok: true,
    ...getPiSnapshot(),
  });
}
