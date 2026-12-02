import {
  fetchCoinGeckoTokenInfo,
  fetchSolanaNewPools,
  fetchSolanaTrendingPools,
  fetchTopGainersLosers,
  fetchTrendingCoins,
  getDataTier,
} from "./coingecko";
import {
  inspectSolanaMintOnchain,
  inspectSolanaWalletOnchain,
} from "./solana";
import type { McpToolDefinition, TokenAuditSnapshot } from "./types";

export const MCP_PROTOCOL_VERSION = "2024-11-05";

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "scan_solana_trending_pools",
    description:
      "Fetch live trending Solana DEX liquidity pools from CoinGecko Pro/Onchain API with reserve USD, 24h volume, buy/sell pressure, and computed safety/momentum scores.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum number of pools to return (1-20, default 10).",
        },
      },
    },
  },
  {
    name: "scan_solana_new_pools",
    description:
      "Scan newly created Solana DEX pools from CoinGecko Pro/Onchain API to flag fresh pool risks, thin reserves, and wash-trading turnover anomalies.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum number of new pools to return (1-20, default 10).",
        },
      },
    },
  },
  {
    name: "inspect_solana_token",
    description:
      "Cross-reference a Solana SPL / Token-2022 mint across CoinGecko Onchain (/tokens/{mint}/info) and live Solana RPC (mintAuthority, freezeAuthority, supply, decimals) to produce a composite safety verdict.",
    inputSchema: {
      type: "object",
      properties: {
        mint: {
          type: "string",
          description: "Solana token mint base58 public key.",
        },
      },
      required: ["mint"],
    },
  },
  {
    name: "get_top_gainers_losers",
    description:
      "Retrieve 24h global crypto top gainers and losers via CoinGecko Pro /coins/top_gainers_losers (with automatic market fallback).",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum gainers/losers per bucket (1-10, default 6).",
        },
      },
    },
  },
  {
    name: "get_trending_coins",
    description:
      "Retrieve global CoinGecko search trending coins, prices, and 24h momentum to cross-check macro sentiment against Solana DEX flows.",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Maximum trending coins to return (1-10, default 8).",
        },
      },
    },
  },
  {
    name: "inspect_solana_wallet",
    description:
      "Inspect a live Solana wallet address on mainnet RPC for SOL balance and non-zero SPL + Token-2022 holdings.",
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          description: "Solana wallet public key (base58).",
        },
      },
      required: ["address"],
    },
  },
];

export async function auditSolanaTokenCombined(
  mint: string,
  symbolHint?: string,
  nameHint?: string
): Promise<TokenAuditSnapshot> {
  const [cgInfo, onchainInfo] = await Promise.all([
    fetchCoinGeckoTokenInfo(mint),
    inspectSolanaMintOnchain(mint),
  ]);

  const riskReasons: string[] = [];
  const mintAuthorityActive = onchainInfo.mintAuthorityActive ?? null;
  const freezeAuthorityActive = onchainInfo.freezeAuthorityActive ?? null;
  const top10HolderPct = cgInfo.top10HolderPct ?? null;
  const gtScore = cgInfo.gtScore ?? null;

  if (mintAuthorityActive) {
    riskReasons.push("Mint authority still active (supply can be inflated)");
  }
  if (freezeAuthorityActive) {
    riskReasons.push("Freeze authority active (accounts can be frozen)");
  }
  if (top10HolderPct !== null && top10HolderPct > 45) {
    riskReasons.push(`High top-10 concentration (${top10HolderPct.toFixed(1)}%)`);
  }
  if (gtScore !== null && gtScore < 45) {
    riskReasons.push(`Low CoinGecko GT trust score (${gtScore.toFixed(1)}/100)`);
  }

  let safetyVerdict: TokenAuditSnapshot["safetyVerdict"] = "PASS";
  if (mintAuthorityActive || (top10HolderPct !== null && top10HolderPct > 65)) {
    safetyVerdict = "REJECT";
  } else if (riskReasons.length > 0) {
    safetyVerdict = "CAUTION";
  }

  return {
    mint,
    symbol: (cgInfo.symbol || symbolHint || "TOKEN").toUpperCase(),
    name: cgInfo.name || nameHint || symbolHint || "Solana Token",
    coingeckoCoinId: cgInfo.coingeckoCoinId ?? null,
    imageUrl: cgInfo.imageUrl ?? null,
    gtScore,
    holdersCount: cgInfo.holdersCount ?? null,
    top10HolderPct,
    mintAuthorityActive,
    freezeAuthorityActive,
    decimals: onchainInfo.decimals ?? null,
    supplyFormatted: onchainInfo.supplyFormatted ?? null,
    tokenProgram: onchainInfo.tokenProgram ?? "Unknown",
    safetyVerdict,
    riskReasons,
  };
}

export async function executeMcpTool(
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ result: unknown; latencyMs: number }> {
  const started = Date.now();
  const limitRaw = Number(args.limit ?? 10);
  const limit = Number.isFinite(limitRaw)
    ? Math.max(1, Math.min(20, Math.round(limitRaw)))
    : 10;

  let result: unknown;
  switch (name) {
    case "scan_solana_trending_pools": {
      const pools = await fetchSolanaTrendingPools(limit);
      result = { dataTier: getDataTier(), count: pools.length, pools };
      break;
    }
    case "scan_solana_new_pools": {
      const pools = await fetchSolanaNewPools(limit);
      result = { dataTier: getDataTier(), count: pools.length, pools };
      break;
    }
    case "inspect_solana_token": {
      const mint = String(args.mint ?? "").trim();
      if (!mint) throw new Error("Missing required parameter: mint");
      const audit = await auditSolanaTokenCombined(mint);
      result = { dataTier: getDataTier(), audit };
      break;
    }
    case "get_top_gainers_losers": {
      const gl = await fetchTopGainersLosers();
      result = {
        dataTier: getDataTier(),
        topGainers: gl.gainers.slice(0, limit),
        topLosers: gl.losers.slice(0, limit),
      };
      break;
    }
    case "get_trending_coins": {
      const coins = await fetchTrendingCoins();
      result = { dataTier: getDataTier(), coins: coins.slice(0, limit) };
      break;
    }
    case "inspect_solana_wallet": {
      const address = String(args.address ?? "").trim();
      if (!address) throw new Error("Missing required parameter: address");
      const wallet = await inspectSolanaWalletOnchain(address);
      result = { wallet };
      break;
    }
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }

  return { result, latencyMs: Date.now() - started };
}
