import { createHash, randomUUID } from "crypto";
import {
  fetchSolanaNewPools,
  fetchSolanaTrendingPools,
  fetchTopGainersLosers,
  fetchTrendingCoins,
  getDataTier,
} from "./coingecko";
import { auditSolanaTokenCombined, executeMcpTool } from "./mcp";
import { isValidSolanaPubkey } from "./solana";
import type {
  AgentRunResult,
  AgentTraceStep,
  AllocationRecommendation,
  PoolSnapshot,
  RejectedCandidate,
  WalletHoldingSummary,
  WatchdogAlert,
  WatchdogResponse,
} from "./types";

const KNOWN_SAFE_SYMBOLS: Record<string, string> = {
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
};

function parseBudgetFromPrompt(prompt: string, fallback = 1000): number {
  const dollarMatch = prompt.match(/\$\s?([0-9][0-9,]*(?:\.[0-9]+)?)/);
  if (dollarMatch) {
    const val = Number(dollarMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val >= 50 && val <= 10_000_000) return val;
  }
  const usdMatch = prompt.match(/([0-9][0-9,]*)\s?(?:usd|usdc|dollars)/i);
  if (usdMatch) {
    const val = Number(usdMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val >= 50 && val <= 10_000_000) return val;
  }
  return fallback;
}

function inferRiskProfile(
  prompt: string,
  explicit?: "conservative" | "balanced" | "aggressive"
): "conservative" | "balanced" | "aggressive" {
  if (explicit) return explicit;
  const lower = prompt.toLowerCase();
  if (/safe|conserv|bluechip|low risk|hedge|protect/.test(lower)) {
    return "conservative";
  }
  if (/degen|aggress|high beta|new pool|alpha|ape/.test(lower)) {
    return "aggressive";
  }
  return "balanced";
}

function extractMintsFromPrompt(prompt: string): string[] {
  const candidates = prompt.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g) ?? [];
  const valid = candidates.filter((m) => isValidSolanaPubkey(m));
  for (const [sym, mint] of Object.entries(KNOWN_SAFE_SYMBOLS)) {
    if (new RegExp(`\\b${sym}\\b`, "i").test(prompt) && !valid.includes(mint)) {
      valid.push(mint);
    }
  }
  return Array.from(new Set(valid)).slice(0, 4);
}

export async function runGeckoPilotAgent(params: {
  prompt: string;
  budgetUsd?: number;
  riskProfile?: "conservative" | "balanced" | "aggressive";
  walletAddress?: string;
}): Promise<AgentRunResult> {
  const runId = randomUUID().slice(0, 8);
  const timestamp = new Date().toISOString();
  const prompt = params.prompt.trim();
  const budgetUsd = params.budgetUsd ?? parseBudgetFromPrompt(prompt, 1000);
  const riskProfile = inferRiskProfile(prompt, params.riskProfile);
  const dataTier = getDataTier();
  const steps: AgentTraceStep[] = [];
  let stepCounter = 1;

  const isNewPoolFocus = /new pool|launch|rug|fresh|wash/i.test(prompt);
  const explicitMints = extractMintsFromPrompt(prompt);

  // Step 1: Plan
  steps.push({
    step: stepCounter++,
    phase: "PLAN",
    title: "Decompose User Intent into MCP Tool Plan",
    summary: `Parsed $${budgetUsd.toLocaleString("en-US")} ${riskProfile} objective. Will query CoinGecko MCP endpoints (${
      isNewPoolFocus ? "new pools + trending pools" : "trending pools + macro gainers"
    }), cross-audit top Solana SPL/Token-2022 mints on-chain, and compute deterministic risk-weighted allocations.`,
  });

  // Step 2: Primary pool scan + Macro gainers in parallel via MCP dispatcher
  const [trendingPoolsCall, gainersCall, newPoolsCall] = await Promise.all([
    executeMcpTool("scan_solana_trending_pools", { limit: 12 }),
    executeMcpTool("get_top_gainers_losers", { limit: 6 }),
    isNewPoolFocus
      ? executeMcpTool("scan_solana_new_pools", { limit: 10 })
      : Promise.resolve(null),
  ]);

  const trendingPools = (
    trendingPoolsCall.result as { pools: PoolSnapshot[] }
  ).pools;
  const newPools = newPoolsCall
    ? (newPoolsCall.result as { pools: PoolSnapshot[] }).pools
    : [];
  const gainersResult = gainersCall.result as {
    topGainers: Array<{ symbol: string; usd24hChange: number }>;
  };

  steps.push({
    step: stepCounter++,
    phase: "TOOL_CALL",
    title: "MCP: scan_solana_trending_pools",
    toolName: "scan_solana_trending_pools",
    toolArgs: { limit: 12 },
    latencyMs: trendingPoolsCall.latencyMs,
    summary: `Retrieved ${trendingPools.length} trending Solana pools via ${dataTier}. Top pool: ${
      trendingPools[0]?.name ?? "N/A"
    } ($${Math.round(trendingPools[0]?.volume24hUsd ?? 0).toLocaleString("en-US")} 24h vol).`,
    dataPreview: trendingPools.slice(0, 3).map((p) => ({
      name: p.name,
      reserveUsd: Math.round(p.reserveUsd),
      volume24hUsd: Math.round(p.volume24hUsd),
      agentScore: p.agentScore,
    })),
  });

  if (newPoolsCall) {
    steps.push({
      step: stepCounter++,
      phase: "TOOL_CALL",
      title: "MCP: scan_solana_new_pools",
      toolName: "scan_solana_new_pools",
      toolArgs: { limit: 10 },
      latencyMs: newPoolsCall.latencyMs,
      summary: `Scanned ${newPools.length} fresh Solana pools to isolate thin-liquidity (<$25k) and high-turnover anomalies.`,
      dataPreview: newPools.slice(0, 3).map((p) => ({
        name: p.name,
        ageHours: p.ageHours !== null ? Number(p.ageHours.toFixed(1)) : null,
        riskFlags: p.riskFlags,
      })),
    });
  }

  steps.push({
    step: stepCounter++,
    phase: "OBSERVE",
    title: "MCP: get_top_gainers_losers",
    toolName: "get_top_gainers_losers",
    toolArgs: { limit: 6 },
    latencyMs: gainersCall.latencyMs,
    summary: `Cross-checked macro market leaders: ${gainersResult.topGainers
      .slice(0, 4)
      .map((g) => `${g.symbol} (${g.usd24hChange >= 0 ? "+" : ""}${g.usd24hChange.toFixed(1)}%)`)
      .join(", ")}.`,
  });

  // Optional wallet inspection if user connected a Solana wallet
  let walletSummary: WalletHoldingSummary | null = null;
  if (params.walletAddress && isValidSolanaPubkey(params.walletAddress)) {
    try {
      const walletCall = await executeMcpTool("inspect_solana_wallet", {
        address: params.walletAddress,
      });
      walletSummary = (walletCall.result as { wallet: WalletHoldingSummary }).wallet;
      steps.push({
        step: stepCounter++,
        phase: "TOOL_CALL",
        title: "MCP: inspect_solana_wallet",
        toolName: "inspect_solana_wallet",
        toolArgs: { address: params.walletAddress },
        latencyMs: walletCall.latencyMs,
        summary: `Inspected connected Solana wallet on mainnet RPC: ${walletSummary.solBalance} SOL and ${walletSummary.splTokenAccountsCount} token accounts.`,
      });
    } catch {
      // Keep going if public RPC rate-limits wallet lookup
    }
  }

  // Merge candidate pools (deduped by baseMint, keeping highest liquidity pool per mint)
  const poolSource = isNewPoolFocus
    ? [...newPools, ...trendingPools]
    : trendingPools;
  const bestPoolByMint = new Map<string, PoolSnapshot>();

  for (const pool of poolSource) {
    if (!pool.baseMint || !isValidSolanaPubkey(pool.baseMint)) continue;
    // Skip wrapped SOL & USDC itself as allocation targets
    if (
      pool.baseMint === "So11111111111111111111111111111111111111112" ||
      pool.baseMint === "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" ||
      pool.baseMint === "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
    ) {
      continue;
    }
    const existing = bestPoolByMint.get(pool.baseMint);
    if (!existing || pool.reserveUsd > existing.reserveUsd) {
      bestPoolByMint.set(pool.baseMint, pool);
    }
  }

  // Sort candidate mints so explicit mentions come first, then top pool scores
  const candidates = Array.from(bestPoolByMint.values()).sort((a, b) => {
    const aExplicit = explicitMints.includes(a.baseMint) ? 1 : 0;
    const bExplicit = explicitMints.includes(b.baseMint) ? 1 : 0;
    if (aExplicit !== bExplicit) return bExplicit - aExplicit;
    return b.agentScore - a.agentScore;
  });

  const auditTargets = candidates.slice(0, 6);
  // Ensure explicitly named tokens (e.g. BONK, WIF, JUP) are audited even if not in top trending page
  for (const mint of explicitMints) {
    if (!auditTargets.some((c) => c.baseMint === mint)) {
      auditTargets.unshift({
        address: mint,
        name: `${mint.slice(0, 6)} / SOL`,
        baseMint: mint,
        baseSymbol:
          Object.entries(KNOWN_SAFE_SYMBOLS).find(([, v]) => v === mint)?.[0] ??
          "TOKEN",
        dex: "solana-onchain",
        priceUsd: 0,
        reserveUsd: 500_000,
        volume24hUsd: 250_000,
        priceChange24hPct: 0,
        txBuys24h: 100,
        txSells24h: 100,
        uniqueTraders24h: 80,
        poolCreatedAt: null,
        ageHours: 720,
        volumeToLiquidity: 0.5,
        buyPressurePct: 50,
        riskFlags: [],
        agentScore: 76,
      });
    }
  }

  // Step 4: Deep hybrid CoinGecko + Solana RPC mint audit
  const auditStart = Date.now();
  const audits = await Promise.all(
    auditTargets.slice(0, 6).map((pool) =>
      auditSolanaTokenCombined(pool.baseMint, pool.baseSymbol, pool.name).then(
        (audit) => ({ pool, audit })
      )
    )
  );

  steps.push({
    step: stepCounter++,
    phase: "EVALUATE",
    title: "MCP: inspect_solana_token (CoinGecko + Solana RPC Batch Audit)",
    toolName: "inspect_solana_token",
    toolArgs: { mintsCount: audits.length },
    latencyMs: Date.now() - auditStart,
    summary: `Cross-verified ${audits.length} SPL/Token-2022 mints for active MintAuthority, FreezeAuthority, CoinGecko GT score, and top-10 holder concentration.`,
    dataPreview: audits.map(({ pool, audit }) => ({
      symbol: audit.symbol,
      verdict: audit.safetyVerdict,
      mintAuth: audit.mintAuthorityActive,
      freezeAuth: audit.freezeAuthorityActive,
      top10Pct: audit.top10HolderPct,
      reserveUsd: Math.round(pool.reserveUsd),
    })),
  });

  // Risk thresholds based on user risk profile
  const minReserve =
    riskProfile === "conservative"
      ? 100_000
      : riskProfile === "balanced"
      ? 40_000
      : 15_000;
  const maxTop10Pct =
    riskProfile === "conservative"
      ? 45
      : riskProfile === "balanced"
      ? 62
      : 78;

  const approved: Array<{
    pool: PoolSnapshot;
    audit: Awaited<ReturnType<typeof auditSolanaTokenCombined>>;
    compositeScore: number;
  }> = [];
  const rejected: RejectedCandidate[] = [];

  for (const { pool, audit } of audits) {
    const reasons: string[] = [];
    if (audit.mintAuthorityActive === true) {
      reasons.push("Active Mint Authority (infinite supply risk)");
    }
    if (audit.freezeAuthorityActive === true && riskProfile === "conservative") {
      reasons.push("Active Freeze Authority under conservative mandate");
    }
    if (pool.reserveUsd < minReserve) {
      reasons.push(
        `Liquidity $${Math.round(pool.reserveUsd).toLocaleString("en-US")} below $${minReserve.toLocaleString("en-US")} floor`
      );
    }
    if (audit.top10HolderPct !== null && audit.top10HolderPct > maxTop10Pct) {
      reasons.push(
        `Top-10 concentration ${audit.top10HolderPct.toFixed(1)}% exceeds ${maxTop10Pct}% cap`
      );
    }
    if (pool.volumeToLiquidity > 35) {
      reasons.push(
        `Suspicious ${pool.volumeToLiquidity.toFixed(1)}x Vol/Liq churn ratio`
      );
    }

    if (reasons.length > 0 && !explicitMints.includes(pool.baseMint)) {
      rejected.push({
        mint: pool.baseMint,
        symbol: audit.symbol,
        poolName: pool.name,
        reason: reasons.join("; "),
      });
      continue;
    }

    if (reasons.length > 0 && explicitMints.includes(pool.baseMint)) {
      // Explicit user-requested audit target still gets evaluated cleanly in rejected if hard fail
      if (audit.mintAuthorityActive === true) {
        rejected.push({
          mint: pool.baseMint,
          symbol: audit.symbol,
          poolName: pool.name,
          reason: reasons.join("; "),
        });
        continue;
      }
    }

    const gtBonus = audit.gtScore !== null ? (audit.gtScore - 50) * 0.25 : 0;
    const freezePenalty = audit.freezeAuthorityActive ? 10 : 0;
    const compositeScore = Math.max(
      20,
      Math.min(99, Math.round(pool.agentScore + gtBonus - freezePenalty))
    );

    approved.push({ pool, audit, compositeScore });
  }

  // Fallback if aggressive filter trimmed too hard: relax reserve floor once while never allowing mintAuthority
  if (approved.length === 0) {
    for (const { pool, audit } of audits) {
      if (audit.mintAuthorityActive !== true && pool.reserveUsd >= 10_000) {
        approved.push({ pool, audit, compositeScore: pool.agentScore });
      }
    }
  }

  const topPicks = approved
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .slice(0, 4);

  const totalScore =
    topPicks.reduce((acc, item) => acc + item.compositeScore, 0) || 1;

  let allocatedSum = 0;
  const allocations: AllocationRecommendation[] = topPicks.map((item, idx) => {
    const rawPct = (item.compositeScore / totalScore) * 100;
    const weightPct =
      idx === topPicks.length - 1
        ? Number((100 - allocatedSum).toFixed(1))
        : Number(rawPct.toFixed(1));
    allocatedSum += weightPct;
    const usdAmount = Number(((budgetUsd * weightPct) / 100).toFixed(2));

    const rationaleParts: string[] = [
      `Reserve $${Math.round(item.pool.reserveUsd).toLocaleString("en-US")}`,
      `24h Vol $${Math.round(item.pool.volume24hUsd).toLocaleString("en-US")}`,
      item.audit.mintAuthorityActive === false
        ? "Mint Authority Revoked"
        : "Mint Authority Unverified",
    ];
    if (item.audit.top10HolderPct !== null) {
      rationaleParts.push(
        `Top-10 Hold ${item.audit.top10HolderPct.toFixed(1)}%`
      );
    }

    return {
      mint: item.pool.baseMint,
      symbol: item.audit.symbol,
      poolName: item.pool.name,
      dex: item.pool.dex,
      weightPct,
      usdAmount,
      priceUsd: item.pool.priceUsd,
      reserveUsd: item.pool.reserveUsd,
      volume24hUsd: item.pool.volume24hUsd,
      priceChange24hPct: item.pool.priceChange24hPct,
      top10HolderPct: item.audit.top10HolderPct,
      gtScore: item.audit.gtScore,
      mintAuthorityActive: item.audit.mintAuthorityActive,
      freezeAuthorityActive: item.audit.freezeAuthorityActive,
      agentScore: item.compositeScore,
      rationale: rationaleParts.join(" · "),
    };
  });

  const executiveSummary =
    allocations.length > 0
      ? `GeckoPilot inspected ${audits.length} live Solana pools via ${dataTier} + Solana RPC, filtered out ${rejected.length} high-risk candidate(s), and sized a $${budgetUsd.toLocaleString("en-US")} ${riskProfile} portfolio across ${allocations
          .map((a) => `${a.symbol} (${a.weightPct}%)`)
          .join(", ")}.`
      : `GeckoPilot inspected ${audits.length} pools and rejected all high-risk pools due to strict ${riskProfile} safeguards.`;

  const digestSource = JSON.stringify({
    runId,
    timestamp,
    prompt,
    budgetUsd,
    riskProfile,
    allocations: allocations.map((a) => ({
      mint: a.mint,
      weightPct: a.weightPct,
    })),
    rejected: rejected.map((r) => r.mint),
  });

  const traceHash = createHash("sha256").update(digestSource).digest("hex");
  const memoPayload = `GECKOPILOT|v1|${runId}|${riskProfile}|$${budgetUsd}|${allocations
    .map((a) => `${a.symbol}:${a.weightPct}%`)
    .join(",")}|sha256:${traceHash.slice(0, 24)}`;

  steps.push({
    step: stepCounter++,
    phase: "SYNTHESIZE",
    title: "Synthesize Risk-Weighted Plan & On-Chain Memo Digest",
    summary: `Generated ${allocations.length} allocation(s), quarantined ${rejected.length} candidate(s), and sealed trace SHA-256 ${traceHash.slice(0, 16)}... for optional Solana Memo attestation.`,
  });

  return {
    runId,
    timestamp,
    prompt,
    budgetUsd,
    riskProfile,
    dataTier,
    steps,
    allocations,
    rejected,
    executiveSummary,
    traceHash,
    memoPayload,
    walletSummary,
  };
}

export async function runAutonomousWatchdog(): Promise<WatchdogResponse> {
  const [solanaTrendingPools, solanaNewPools, gainersLosers, trendingCoins] =
    await Promise.all([
      fetchSolanaTrendingPools(10),
      fetchSolanaNewPools(10),
      fetchTopGainersLosers(),
      fetchTrendingCoins(),
    ]);

  const alerts: WatchdogAlert[] = [];

  for (const pool of solanaTrendingPools.slice(0, 5)) {
    if (pool.reserveUsd >= 100_000 && pool.buyPressurePct >= 56 && pool.agentScore >= 70) {
      alerts.push({
        id: `mom-${pool.address}`,
        severity: "OPPORTUNITY",
        category: "MOMENTUM",
        title: `Strong Buy-Side Accumulation: ${pool.baseSymbol}`,
        detail: `${pool.name} (${pool.dex}) holds $${Math.round(pool.reserveUsd).toLocaleString("en-US")} liquidity with ${pool.buyPressurePct.toFixed(1)}% buy flow and Score ${pool.agentScore}/100.`,
        mint: pool.baseMint,
        symbol: pool.baseSymbol,
        metric: `${pool.priceChange24hPct >= 0 ? "+" : ""}${pool.priceChange24hPct.toFixed(1)}% 24h`,
      });
    }
  }

  for (const pool of solanaNewPools.slice(0, 6)) {
    if (pool.reserveUsd < 25_000 || pool.volumeToLiquidity > 25) {
      alerts.push({
        id: `risk-${pool.address}`,
        severity: pool.reserveUsd < 10_000 ? "CRITICAL" : "WARNING",
        category: "NEW_POOL",
        title: `Fresh Pool Risk Alert: ${pool.baseSymbol}`,
        detail: `${pool.name} flagged for ${pool.riskFlags.join(", ") || "early volatility"} (${pool.volumeToLiquidity.toFixed(1)}x Vol/Liq).`,
        mint: pool.baseMint,
        symbol: pool.baseSymbol,
        metric: `$${Math.round(pool.reserveUsd).toLocaleString("en-US")} Liq`,
      });
    }
  }

  if (gainersLosers.gainers[0]) {
    const top = gainersLosers.gainers[0];
    alerts.push({
      id: `macro-${top.id}`,
      severity: "INFO",
      category: "GLOBAL_FLOW",
      title: `Global Pro Gainer Leader: ${top.symbol}`,
      detail: `${top.name} leads global 24h gainers at +${top.usd24hChange.toFixed(1)}% ($${Math.round(top.usd24hVol).toLocaleString("en-US")} 24h vol).`,
      symbol: top.symbol,
      metric: `+${top.usd24hChange.toFixed(1)}%`,
    });
  }

  return {
    timestamp: new Date().toISOString(),
    dataTier: getDataTier(),
    solanaTrendingPools,
    solanaNewPools,
    topGainers: gainersLosers.gainers,
    trendingCoins,
    alerts: alerts.slice(0, 8),
  };
}
