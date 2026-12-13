import { NextResponse } from "next/server";
import { ensurePiDriftLoop, getPiSnapshot } from "@/lib/piStore";

export async function GET(request: Request) {
  const token = process.env.SHORE_GUIDE_API_TOKEN;
  const auth = request.headers.get("authorization");
  if (!token || (auth !== "Bearer " + token && auth !== "Basic " + Buffer.from("operator:" + token).toString("base64"))) {
    return new Response(JSON.stringify({ok:false,error:"Unauthorized"}), {status:401,headers:{"Content-Type":"application/json","WWW-Authenticate": "Basic realm=\"Shore Guide\""}});
  }

  ensurePiDriftLoop();
  return NextResponse.json({
    ok: true,
    ...getPiSnapshot(),
  });
}
