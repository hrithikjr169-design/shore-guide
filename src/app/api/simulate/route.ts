import { NextResponse } from "next/server";
import {
  ensurePiDriftLoop,
  runSimulationCommand,
  type SimulationCommand,
} from "@/lib/piStore";

export async function POST(request: Request) {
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
