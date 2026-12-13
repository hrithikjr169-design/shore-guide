import { NextResponse } from "next/server";
import {
  ensurePiDriftLoop,
  runSimulationCommand,
  type SimulationCommand,
} from "@/lib/piStore";

export async function POST(request: Request) {
  const token = process.env.SHORE_GUIDE_API_TOKEN;
  const auth = request.headers.get("authorization");
  if (!token || (auth !== "Bearer " + token && auth !== "Basic " + Buffer.from("operator:" + token).toString("base64"))) {
    return new Response(JSON.stringify({ok:false,error:"Unauthorized"}), {status:401,headers:{"Content-Type":"application/json","WWW-Authenticate": "Basic realm=\"Shore Guide\""}});
  }

  try {
    ensurePiDriftLoop();
    const cmd = (await request.json()) as SimulationCommand;
    if (!cmd || !["TRIGGER_ALERT","CLEAR_DEVICE_ALERT","TOGGLE_GPS_LOSS","STEP_GPS_DRIFT","SET_AUTO_DRIFT","SET_DRIFT_SPEED","RESET_FLEET"].includes(cmd.type)) {
      return NextResponse.json(
        { ok: false, error: "Missing simulation command type" },
        { status: 400 }
      );
    }
    const snapshot = runSimulationCommand(cmd);
    return NextResponse.json({ ok: true, snapshot });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid simulation command" },
      { status: 400 }
    );
  }
}
