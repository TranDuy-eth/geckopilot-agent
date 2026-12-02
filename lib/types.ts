export type DataTier =
  | "CoinGecko Pro/Analyst API"
  | "CoinGecko Demo API"
  | "CoinGecko Public API";

export interface PoolSnapshot {
  address: string;
  name: string;
  baseMint: string;
  baseSymbol: string;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  txBuys24h: number;
  txSells24h: number;
  uniqueTraders24h: number;
  poolCreatedAt: string | null;
  ageHours: number | null;
  volumeToLiquidity: number;
  buyPressurePct: number;
  riskFlags: string[];
  agentScore: number;
}

export interface TokenAuditSnapshot {
  mint: string;
  symbol: string;
  name: string;
  coingeckoCoinId: string | null;
  imageUrl: string | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10HolderPct: number | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  decimals: number | null;
  supplyFormatted: string | null;
  tokenProgram: "SPL Token" | "Token-2022" | "Unknown";
  safetyVerdict: "PASS" | "CAUTION" | "REJECT";
  riskReasons: string[];
}

export interface GainerCoin {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  marketCapRank: number | null;
  usd: number;
  usd24hVol: number;
  usd24hChange: number;
}

export interface TrendingCoinItem {
  id: string;
  symbol: string;
  name: string;
  thumb: string | null;
  marketCapRank: number | null;
  priceUsd: number | null;
  priceChange24hPct: number | null;
  volume24hUsd: number | null;
}

export interface WalletHoldingSummary {
  address: string;
  solBalance: number;
  splTokenAccountsCount: number;
  topTokenMints: Array<{
    mint: string;
    uiAmount: number;
    decimals: number;
    program: "SPL Token" | "Token-2022";
  }>;
  rpcEndpoint: string;
}

export interface AgentTraceStep {
  step: number;
  phase: "PLAN" | "TOOL_CALL" | "OBSERVE" | "EVALUATE" | "SYNTHESIZE";
  title: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  latencyMs?: number;
  summary: string;
  dataPreview?: unknown;
}

export interface AllocationRecommendation {
  mint: string;
  symbol: string;
  poolName: string;
  dex: string;
  weightPct: number;
  usdAmount: number;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  top10HolderPct: number | null;
  gtScore: number | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  agentScore: number;
  rationale: string;
}

export interface RejectedCandidate {
  mint: string;
  symbol: string;
  poolName: string;
  reason: string;
}

export interface AgentRunResult {
  runId: string;
  timestamp: string;
  prompt: string;
  budgetUsd: number;
  riskProfile: "conservative" | "balanced" | "aggressive";
  dataTier: DataTier;
  steps: AgentTraceStep[];
  allocations: AllocationRecommendation[];
  rejected: RejectedCandidate[];
  executiveSummary: string;
  traceHash: string;
  memoPayload: string;
  walletSummary: WalletHoldingSummary | null;
}

export interface WatchdogAlert {
  id: string;
  severity: "INFO" | "OPPORTUNITY" | "WARNING" | "CRITICAL";
  category: "MOMENTUM" | "NEW_POOL" | "SAFETY" | "GLOBAL_FLOW";
  title: string;
  detail: string;
  mint?: string;
  symbol?: string;
  metric?: string;
}

export interface WatchdogResponse {
  timestamp: string;
  dataTier: DataTier;
  solanaTrendingPools: PoolSnapshot[];
  solanaNewPools: PoolSnapshot[];
  topGainers: GainerCoin[];
  trendingCoins: TrendingCoinItem[];
  alerts: WatchdogAlert[];
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required?: string[];
  };
}
