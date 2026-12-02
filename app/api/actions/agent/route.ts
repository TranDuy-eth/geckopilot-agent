import { NextRequest, NextResponse } from "next/server";
import { runGeckoPilotAgent } from "@/lib/agent";
import { buildMemoAttestationTransaction, isValidSolanaPubkey } from "@/lib/solana";

export const dynamic = "force-dynamic";

const BLINK_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: BLINK_HEADERS });
}

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  return NextResponse.json(
    {
      type: "action",
      icon: `${origin}/icon.svg`,
      title: "GeckoPilot AI Agent · Solana Allocation & Audit Blink",
      description:
        "Invoke the CoinGecko Pro MCP + Solana RPC safety agent right from a Solana Action, then seal the SHA-256 reasoning digest on-chain via Solana Memo.",
      label: "Run & Attest GeckoPilot",
      links: {
        actions: [
          {
            type: "transaction",
            label: "Run Safe $1k Strategy & Attest",
            href: `${origin}/api/actions/agent?budget=1000&risk=conservative`,
          },
          {
            type: "transaction",
            label: "Custom Strategy & Attest",
            href: `${origin}/api/actions/agent?budget={budget}&risk={risk}&prompt={prompt}`,
            parameters: [
              {
                name: "prompt",
                label: "Agent Prompt (e.g. Safe high-momentum Solana tokens)",
                required: true,
              },
              {
                name: "budget",
                label: "Budget USD (e.g. 1000)",
                required: false,
              },
              {
                name: "risk",
                label: "Risk Profile (conservative | balanced | aggressive)",
                required: false,
              },
            ],
          },
        ],
      },
    },
    { headers: BLINK_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const account = String(body?.account ?? "").trim();
    if (!isValidSolanaPubkey(account)) {
      return NextResponse.json(
        { message: "Invalid Solana account public key" },
        { status: 400, headers: BLINK_HEADERS }
      );
    }

    const sp = req.nextUrl.searchParams;
    const prompt =
      sp.get("prompt")?.trim() ||
      "Find safe high-momentum Solana tokens and build a balanced allocation";
    const budgetRaw = Number(sp.get("budget") ?? 1000);
    const budgetUsd =
      Number.isFinite(budgetRaw) && budgetRaw >= 50 ? budgetRaw : 1000;
    const riskRaw = sp.get("risk");
    const riskProfile =
      riskRaw === "conservative" ||
      riskRaw === "balanced" ||
      riskRaw === "aggressive"
        ? riskRaw
        : "balanced";

    const runResult = await runGeckoPilotAgent({
      prompt,
      budgetUsd,
      riskProfile,
      walletAddress: account,
    });

    const built = await buildMemoAttestationTransaction({
      payerAddress: account,
      memoText: runResult.memoPayload,
    });

    return NextResponse.json(
      {
        type: "transaction",
        transaction: built.transactionBase64,
        message: `${runResult.executiveSummary} [Trace ${runResult.traceHash.slice(0, 14)}...]`,
      },
      { headers: BLINK_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        message:
          err instanceof Error ? err.message : "Failed to execute Agent Blink",
      },
      { status: 500, headers: BLINK_HEADERS }
    );
  }
}
