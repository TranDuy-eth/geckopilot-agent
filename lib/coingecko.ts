import { withCache } from "./cache";
import type {
  DataTier,
  GainerCoin,
  PoolSnapshot,
  TokenAuditSnapshot,
  TrendingCoinItem,
} from "./types";

const PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const PUBLIC_BASE_URL = "https://api.coingecko.com/api/v3";
const GECKOTERMINAL_PUBLIC_BASE_URL = "https://api.geckoterminal.com/api/v2";

export function getDataTier(): DataTier {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tier = process.env.COINGECKO_API_TIER?.trim().toLowerCase();
  if (apiKey && tier === "pro") return "CoinGecko Pro/Analyst API";
  if (apiKey) return "CoinGecko Demo API";
  return "CoinGecko Public API";
}

export function getMarketConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  tier: DataTier;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tierEnv = process.env.COINGECKO_API_TIER?.trim().toLowerCase();
  if (apiKey && tierEnv === "pro") {
    return {
      baseUrl: PRO_BASE_URL,
      headers: { "x-cg-pro-api-key": apiKey, Accept: "application/json" },
      tier: "CoinGecko Pro/Analyst API",
    };
  }
  if (apiKey) {
    return {
      baseUrl: PUBLIC_BASE_URL,
      headers: { "x-cg-demo-api-key": apiKey, Accept: "application/json" },
      tier: "CoinGecko Demo API",
    };
  }
  return {
    baseUrl: PUBLIC_BASE_URL,
    headers: { Accept: "application/json" },
    tier: "CoinGecko Public API",
  };
}

export function getOnchainConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
} {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  const tierEnv = process.env.COINGECKO_API_TIER?.trim().toLowerCase();
  if (apiKey && tierEnv === "pro") {
    return {
      baseUrl: `${PRO_BASE_URL}/onchain`,
      headers: { "x-cg-pro-api-key": apiKey, Accept: "application/json" },
    };
  }
  if (apiKey) {
    return {
      baseUrl: `${PUBLIC_BASE_URL}/onchain`,
      headers: { "x-cg-demo-api-key": apiKey, Accept: "application/json" },
    };
  }
  return {
    baseUrl: GECKOTERMINAL_PUBLIC_BASE_URL,
    headers: { Accept: "application/json" },
  };
}

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko HTTP ${res.status} for ${url}: ${body.slice(0, 180)}`);
  }
  return (await res.json()) as T;
}

interface RawPoolItem {
  id: string;
  attributes?: {
    address?: string;
    name?: string;
    pool_created_at?: string;
    base_token_price_usd?: string | number;
    reserve_in_usd?: string | number;
    volume_usd?: { h24?: string | number };
    price_change_percentage?: { h24?: string | number };
    transactions?: {
      h1?: { buys?: number; sells?: number };
      h24?: { buys?: number; sells?: number; unique_traders?: number; buyers?: number; sellers?: number };
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

interface RawIncludedToken {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    symbol?: string;
    name?: string;
  };
}

function toNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parsePoolItem(
  raw: RawPoolItem,
  includedMap: Map<string, RawIncludedToken>
): PoolSnapshot {
  const attr = raw.attributes ?? {};
  const baseRelId = raw.relationships?.base_token?.data?.id ?? "";
  const includedToken = includedMap.get(baseRelId);
  const baseMint =
    includedToken?.attributes?.address ||
    (baseRelId.startsWith("solana_") ? baseRelId.slice("solana_".length) : baseRelId);

  const name = attr.name ?? "Unknown Pool";
  const baseSymbol =
    includedToken?.attributes?.symbol || name.split("/")[0]?.trim() || "TOKEN";

  const priceUsd = toNum(attr.base_token_price_usd, 0);
  const reserveUsd = toNum(attr.reserve_in_usd, 0);
  const volume24hUsd = toNum(attr.volume_usd?.h24, 0);
  const priceChange24hPct = toNum(attr.price_change_percentage?.h24, 0);

  const tx24 = attr.transactions?.h24;
  const txBuys24h = toNum(tx24?.buys, 0);
  const txSells24h = toNum(tx24?.sells, 0);
  const uniqueTraders24h = toNum(
    tx24?.unique_traders ??
      (toNum(tx24?.buyers, 0) + toNum(tx24?.sellers, 0)),
    0
  );

  const poolCreatedAt = attr.pool_created_at ?? null;
  let ageHours: number | null = null;
  if (poolCreatedAt) {
    const createdMs = Date.parse(poolCreatedAt);
    if (Number.isFinite(createdMs)) {
      ageHours = Math.max(0, (Date.now() - createdMs) / 3_600_000);
    }
  }

  const volumeToLiquidity = reserveUsd > 0 ? volume24hUsd / reserveUsd : 0;
  const totalTx = txBuys24h + txSells24h;
  const buyPressurePct = totalTx > 0 ? (txBuys24h / totalTx) * 100 : 50;

  const riskFlags: string[] = [];
  if (reserveUsd < 25_000) riskFlags.push("Thin liquidity (<$25k)");
  else if (reserveUsd < 100_000) riskFlags.push("Moderate depth (<$100k)");
  if (ageHours !== null && ageHours < 6) riskFlags.push("Fresh pool (<6h)");
  if (volumeToLiquidity > 25) riskFlags.push("Extreme turnover (>25x liq)");
  if (buyPressurePct < 42 && totalTx > 50) riskFlags.push("Sell pressure dominant");
  if (priceChange24hPct > 300) riskFlags.push("Parabolic +300% spike");

  // Deterministic quality/momentum composite (0-100)
  const liqScore = Math.min(35, (Math.log10(Math.max(reserveUsd, 1000)) - 3) * 10);
  const volScore = Math.min(25, (Math.log10(Math.max(volume24hUsd, 1000)) - 3) * 7.5);
  const ageScore = ageHours === null ? 10 : ageHours >= 72 ? 15 : ageHours >= 12 ? 9 : 3;
  const flowScore = Math.min(15, Math.max(0, (buyPressurePct - 35) * 0.4));
  const penalty = riskFlags.length * 7;
  const agentScore = Math.round(
    Math.max(5, Math.min(98, liqScore + volScore + ageScore + flowScore - penalty))
  );

  return {
    address: attr.address ?? raw.id,
    name,
    baseMint,
    baseSymbol,
    dex: raw.relationships?.dex?.data?.id ?? "solana-dex",
    priceUsd,
    reserveUsd,
    volume24hUsd,
    priceChange24hPct,
    txBuys24h,
    txSells24h,
    uniqueTraders24h,
    poolCreatedAt,
    ageHours,
    volumeToLiquidity,
    buyPressurePct,
    riskFlags,
    agentScore,
  };
}

export async function fetchSolanaTrendingPools(limit = 12): Promise<PoolSnapshot[]> {
  return withCache(`cg:solana:trending_pools:${limit}`, 45_000, async () => {
    const { baseUrl, headers } = getOnchainConfig();
    const url = `${baseUrl}/networks/solana/trending_pools?include=base_token&page=1`;
    const json = await fetchJson<{
      data?: RawPoolItem[];
      included?: RawIncludedToken[];
    }>(url, headers);

    const includedMap = new Map<string, RawIncludedToken>();
    for (const item of json.included ?? []) {
      includedMap.set(item.id, item);
    }

    return (json.data ?? [])
      .slice(0, limit)
      .map((item) => parsePoolItem(item, includedMap));
  });
}

export async function fetchSolanaNewPools(limit = 12): Promise<PoolSnapshot[]> {
  return withCache(`cg:solana:new_pools:${limit}`, 45_000, async () => {
    const { baseUrl, headers } = getOnchainConfig();
    const url = `${baseUrl}/networks/solana/new_pools?include=base_token&page=1`;
    const json = await fetchJson<{
      data?: RawPoolItem[];
      included?: RawIncludedToken[];
    }>(url, headers);

    const includedMap = new Map<string, RawIncludedToken>();
    for (const item of json.included ?? []) {
      includedMap.set(item.id, item);
    }

    return (json.data ?? [])
      .slice(0, limit)
      .map((item) => parsePoolItem(item, includedMap));
  });
}

export async function fetchCoinGeckoTokenInfo(
  mint: string
): Promise<Partial<TokenAuditSnapshot>> {
  return withCache(`cg:solana:token_info:${mint}`, 60_000, async () => {
    const { baseUrl, headers } = getOnchainConfig();
    const url = `${baseUrl}/networks/solana/tokens/${mint}/info`;
    try {
      const json = await fetchJson<{
        data?: {
          attributes?: {
            symbol?: string;
            name?: string;
            coingecko_coin_id?: string | null;
            image_url?: string | null;
            gt_score?: number | null;
            holders?: {
              count?: number | null;
              distribution_percentage?: { top_10?: string | number | null };
            };
          };
        };
      }>(url, headers);

      const attr = json.data?.attributes;
      const top10Raw = attr?.holders?.distribution_percentage?.top_10;
      const top10Parsed =
        top10Raw !== null && top10Raw !== undefined && Number.isFinite(Number(top10Raw))
          ? Number(top10Raw)
          : null;

      return {
        mint,
        symbol: attr?.symbol ?? undefined,
        name: attr?.name ?? undefined,
        coingeckoCoinId: attr?.coingecko_coin_id ?? null,
        imageUrl: attr?.image_url ?? null,
        gtScore:
          attr?.gt_score !== undefined && attr?.gt_score !== null
            ? Number(attr.gt_score)
            : null,
        holdersCount:
          attr?.holders?.count !== undefined && attr?.holders?.count !== null
            ? Number(attr.holders.count)
            : null,
        top10HolderPct: top10Parsed,
      };
    } catch {
      return { mint };
    }
  });
}

export async function fetchTopGainersLosers(): Promise<{
  gainers: GainerCoin[];
  losers: GainerCoin[];
}> {
  return withCache("cg:top_gainers_losers:24h", 60_000, async () => {
    const { baseUrl, headers, tier } = getMarketConfig();

    // /coins/top_gainers_losers is a Pro/Analyst exclusive endpoint
    if (tier === "CoinGecko Pro/Analyst API") {
      try {
        const url = `${baseUrl}/coins/top_gainers_losers?vs_currency=usd&duration=24h`;
        const json = await fetchJson<{
          top_gainers?: Array<{
            id: string;
            symbol: string;
            name: string;
            image?: string;
            market_cap_rank?: number | null;
            usd?: number;
            usd_24h_vol?: number;
            usd_24h_change?: number;
          }>;
          top_losers?: Array<{
            id: string;
            symbol: string;
            name: string;
            image?: string;
            market_cap_rank?: number | null;
            usd?: number;
            usd_24h_vol?: number;
            usd_24h_change?: number;
          }>;
        }>(url, headers);

        const mapCoin = (c: NonNullable<typeof json.top_gainers>[number]): GainerCoin => ({
          id: c.id,
          symbol: c.symbol.toUpperCase(),
          name: c.name,
          image: c.image ?? null,
          marketCapRank: c.market_cap_rank ?? null,
          usd: toNum(c.usd, 0),
          usd24hVol: toNum(c.usd_24h_vol, 0),
          usd24hChange: toNum(c.usd_24h_change, 0),
        });

        return {
          gainers: (json.top_gainers ?? []).slice(0, 8).map(mapCoin),
          losers: (json.top_losers ?? []).slice(0, 6).map(mapCoin),
        };
      } catch {
        // Fallback below if key rate-limited or endpoint temporarily unavailable
      }
    }

    const fallbackUrl = `${baseUrl}/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=20&page=1&price_change_percentage=24h`;
    const markets = await fetchJson<
      Array<{
        id: string;
        symbol: string;
        name: string;
        image?: string;
        market_cap_rank?: number | null;
        current_price?: number;
        total_volume?: number;
        price_change_percentage_24h?: number;
      }>
    >(fallbackUrl, headers);

    const mapped = markets.map((m) => ({
      id: m.id,
      symbol: m.symbol.toUpperCase(),
      name: m.name,
      image: m.image ?? null,
      marketCapRank: m.market_cap_rank ?? null,
      usd: toNum(m.current_price, 0),
      usd24hVol: toNum(m.total_volume, 0),
      usd24hChange: toNum(m.price_change_percentage_24h, 0),
    }));

    return {
      gainers: [...mapped]
        .sort((a, b) => b.usd24hChange - a.usd24hChange)
        .slice(0, 8),
      losers: [...mapped]
        .sort((a, b) => a.usd24hChange - b.usd24hChange)
        .slice(0, 6),
    };
  });
}

export async function fetchTrendingCoins(): Promise<TrendingCoinItem[]> {
  return withCache("cg:search:trending", 60_000, async () => {
    const { baseUrl, headers } = getMarketConfig();
    const url = `${baseUrl}/search/trending`;
    const json = await fetchJson<{
      coins?: Array<{
        item?: {
          id?: string;
          symbol?: string;
          name?: string;
          thumb?: string;
          market_cap_rank?: number | null;
          data?: {
            price?: number | string;
            price_change_percentage_24h?: { usd?: number };
            total_volume?: string | number;
          };
        };
      }>;
    }>(url, headers);

    return (json.coins ?? [])
      .slice(0, 10)
      .map((c) => {
        const item = c.item ?? {};
        const volStr = String(item.data?.total_volume ?? "").replace(/[$,]/g, "");
        const volNum = Number(volStr);
        return {
          id: item.id ?? "unknown",
          symbol: (item.symbol ?? "N/A").toUpperCase(),
          name: item.name ?? "Unknown",
          thumb: item.thumb ?? null,
          marketCapRank: item.market_cap_rank ?? null,
          priceUsd:
            item.data?.price !== undefined ? toNum(item.data.price, 0) : null,
          priceChange24hPct:
            item.data?.price_change_percentage_24h?.usd !== undefined
              ? toNum(item.data.price_change_percentage_24h.usd, 0)
              : null,
          volume24hUsd: Number.isFinite(volNum) && volNum > 0 ? volNum : null,
        };
      });
  });
}
