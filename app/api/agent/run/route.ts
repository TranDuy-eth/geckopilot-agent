import { NextRequest, NextResponse } from "next/server";
import { runGeckoPilotAgent } from "@/lib/agent";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt = String(body?.prompt ?? "").trim();
    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 }
      );
    }

    const budgetRaw = body?.budgetUsd !== undefined ? Number(body.budgetUsd) : undefined;
    const budgetUsd =
      budgetRaw !== undefined && Number.isFinite(budgetRaw) && budgetRaw >= 50
        ? budgetRaw
        : undefined;

    const riskProfileRaw = body?.riskProfile;
    const riskProfile =
      riskProfileRaw === "conservative" ||
      riskProfileRaw === "balanced" ||
      riskProfileRaw === "aggressive"
        ? riskProfileRaw
        : undefined;

    const walletAddress =
      typeof body?.walletAddress === "string" ? body.walletAddress.trim() : undefined;

    const result = await runGeckoPilotAgent({
      prompt,
      budgetUsd,
      riskProfile,
      walletAddress,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Agent execution failed",
      },
      { status: 500 }
    );
  }
}
