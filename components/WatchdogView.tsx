"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertOctagon,
  Flame,
  Loader2,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import type { WatchdogResponse } from "@/lib/types";

interface WatchdogViewProps {
  onTierUpdate: (tier: WatchdogResponse["dataTier"]) => void;
}

export function WatchdogView({ onTierUpdate }: WatchdogViewProps) {
  const [data, setData] = useState<WatchdogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadWatchdog() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/watchdog");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Watchdog fetch failed");
      setData(json as WatchdogResponse);
      if (json.dataTier) onTierUpdate(json.dataTier);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Watchdog error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadWatchdog();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-borderSubtle bg-surface p-10 flex items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-solana" />
        <span className="text-sm font-medium">
          Running autonomous CoinGecko Pro + Solana Watchdog scan...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-solana" />
            <span>Autonomous Solana &amp; Global Flow Watchdog</span>
          </h2>
          <p className="text-xs text-slate-400">
            Continuously screens CoinGecko Pro trending pools, fresh pool launches, and
            global top gainers to emit risk &amp; momentum triggers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadWatchdog()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-card border border-borderSubtle hover:border-solana/40 text-xs font-semibold text-white flex items-center gap-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* Alerts Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.alerts.map((alert) => {
              const style =
                alert.severity === "CRITICAL"
                  ? "border-red-500/40 bg-red-500/10 text-red-200"
                  : alert.severity === "WARNING"
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  : alert.severity === "OPPORTUNITY"
                  ? "border-solana/40 bg-solana/10 text-emerald-100"
                  : "border-borderSubtle bg-card text-slate-200";
              return (
                <div key={alert.id} className={`rounded-xl border p-4 ${style}`}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                      <AlertOctagon className="w-3.5 h-3.5" />
                      {alert.severity} · {alert.category}
                    </span>
                    {alert.metric && (
                      <span className="font-mono text-xs font-bold">
                        {alert.metric}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-sm mb-1">{alert.title}</div>
                  <p className="text-xs opacity-90">{alert.detail}</p>
                </div>
              );
            })}
          </div>

          {/* Tables Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Trending Solana Pools */}
            <div className="lg:col-span-7 rounded-2xl border border-borderSubtle bg-surface p-5 overflow-x-auto">
              <div className="flex items-center gap-2 mb-3">
                <Flame className="w-4 h-4 text-gecko" />
                <h3 className="font-bold text-sm text-white">
                  Solana Trending Pools (CoinGecko Onchain)
                </h3>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-borderSubtle">
                  <tr>
                    <th className="py-2 pr-3">Pool</th>
                    <th className="py-2 px-2 text-right">Price</th>
                    <th className="py-2 px-2 text-right">Liquidity</th>
                    <th className="py-2 px-2 text-right">24h Vol</th>
                    <th className="py-2 px-2 text-right">Buy%</th>
                    <th className="py-2 pl-2 text-right">Agent Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSubtle/60">
                  {data.solanaTrendingPools.slice(0, 8).map((pool) => (
                    <tr key={pool.address} className="hover:bg-card/50">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-white">
                          {pool.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {pool.dex}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-200">
                        ${pool.priceUsd < 0.01 ? pool.priceUsd.toPrecision(3) : pool.priceUsd.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-200">
                        ${Math.round(pool.reserveUsd / 1000).toLocaleString("en-US")}k
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono text-slate-200">
                        ${Math.round(pool.volume24hUsd / 1000).toLocaleString("en-US")}k
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">
                        <span
                          className={
                            pool.buyPressurePct >= 52
                              ? "text-solana"
                              : "text-amber-300"
                          }
                        >
                          {pool.buyPressurePct.toFixed(0)}%
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono font-bold text-gecko">
                        {pool.agentScore}/100
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Global Pro Top Gainers */}
            <div className="lg:col-span-5 rounded-2xl border border-borderSubtle bg-surface p-5">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-4 h-4 text-solana" />
                <h3 className="font-bold text-sm text-white">
                  24h Macro Top Gainers ({data.dataTier})
                </h3>
              </div>
              <div className="space-y-2.5">
                {data.topGainers.slice(0, 7).map((coin) => (
                  <div
                    key={coin.id}
                    className="flex items-center justify-between rounded-xl bg-card border border-borderSubtle px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {coin.symbol}{" "}
                        <span className="font-normal text-slate-400">
                          {coin.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        Vol ${Math.round(coin.usd24hVol).toLocaleString("en-US")}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-white font-semibold">
                        ${coin.usd < 0.01 ? coin.usd.toPrecision(3) : coin.usd.toFixed(3)}
                      </div>
                      <div className="text-solana font-bold">
                        +{coin.usd24hChange.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
