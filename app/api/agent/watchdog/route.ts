import { NextResponse } from "next/server";
import { runAutonomousWatchdog } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await runAutonomousWatchdog();
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Watchdog scan failed",
      },
      { status: 500 }
    );
  }
}
