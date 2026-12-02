import { NextRequest, NextResponse } from "next/server";
import { buildMemoAttestationTransaction } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const payerAddress = String(body?.payerAddress ?? "").trim();
    const memoText = String(body?.memoText ?? "").trim();

    if (!payerAddress || !memoText) {
      return NextResponse.json(
        { error: "payerAddress and memoText are required" },
        { status: 400 }
      );
    }

    const built = await buildMemoAttestationTransaction({
      payerAddress,
      memoText,
    });

    return NextResponse.json(built);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build Memo attestation transaction",
      },
      { status: 400 }
    );
  }
}
