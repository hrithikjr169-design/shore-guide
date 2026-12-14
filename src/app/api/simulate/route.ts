import { cloudDemo, requireCloudOperator } from "@/lib/cloudAccess";
import { NextResponse } from "next/server";
import {
  liveStation,
  ensurePiDriftLoop,
  runSimulationCommand,
  type SimulationCommand,
} from "@/lib/piStore";

export async function POST(request: Request) {
  const denied=requireCloudOperator(request); if (denied) return denied;
  try {
    if (liveStation) return NextResponse.json({ok:false,error:"Simulation disabled on live station"}, {status:403});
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
