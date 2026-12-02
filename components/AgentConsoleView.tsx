"use client";

import React, { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileSignature,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { AgentRunResult } from "@/lib/types";

const PRESET_PROMPTS = [
  {
    label: "Safe $1,000 Momentum Basket",
    budget: 1000,
    risk: "conservative" as const,
    prompt:
      "Find safe high-momentum Solana tokens with revoked mint authority and >=$100k pool liquidity, then build a $1,000 conservative allocation.",
  },
  {
    label: "Audit BONK, WIF & JUP Safety",
    budget: 2500,
    risk: "balanced" as const,
    prompt:
      "Audit BONK, WIF, and JUP holder concentration, CoinGecko GT score, and live Solana mint/freeze authorities for a $2,500 balanced strategy.",
  },
  {
    label: "Scan New Pools & Quarantine Rugs",
    budget: 500,
    risk: "balanced" as const,
    prompt:
      "Scan new Solana DEX pools for rug-pull risk, active mint authority, thin liquidity, and wash-trading turnover anomalies across a $500 sleeve.",
  },
  {
    label: "Aggressive Alpha Rotation ($5k)",
    budget: 5000,
    risk: "aggressive" as const,
    prompt:
      "Find the highest volume-momentum trending Solana pools with active buy pressure for an aggressive $5,000 tactical allocation.",
  },
];

function fmtPrice(p: number): string {
  if (p <= 0) return "$0.00";
  if (p >= 1) return `$${p.toFixed(3)}`;
  if (p >= 0.01) return `$${p.toFixed(4)}`;
  return `$${p.toPrecision(4)}`;
}

interface AgentConsoleViewProps {
  onTierUpdate: (tier: AgentRunResult["dataTier"]) => void;
}

export function AgentConsoleView({ onTierUpdate }: AgentConsoleViewProps) {
  const { publicKey, sendTransaction } = useWallet();
  const { connection } = useConnection();

  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0].prompt);
  const [budgetUsd, setBudgetUsd] = useState<number>(1000);
  const [riskProfile, setRiskProfile] = useState<
    "conservative" | "balanced" | "aggressive"
  >("conservative");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentRunResult | null>(null);

  const [attesting, setAttesting] = useState(false);
  const [attestPreview, setAttestPreview] = useState<{
    status: string;
    txSignature?: string;
    memoBytes?: number;
    blockhash?: string;
  } | null>(null);

  async function executeAgent(
    customPrompt?: string,
    customBudget?: number,
    customRisk?: "conservative" | "balanced" | "aggressive"
  ) {
    setRunning(true);
    setError(null);
    setAttestPreview(null);
    try {
      const res = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: customPrompt ?? prompt,
          budgetUsd: customBudget ?? budgetUsd,
          riskProfile: customRisk ?? riskProfile,
          walletAddress: publicKey?.toBase58(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to run agent");
      setResult(json as AgentRunResult);
      if (json.dataTier) onTierUpdate(json.dataTier);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Agent execution error");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    void executeAgent(
      PRESET_PROMPTS[0].prompt,
      PRESET_PROMPTS[0].budget,
      PRESET_PROMPTS[0].risk
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAttestOnChain() {
    if (!result) return;
    setAttesting(true);
    try {
      // If wallet connected, build & prompt wallet signature; otherwise build verifiable dry-run with System/Demo key
      const targetAddress =
        publicKey?.toBase58() || "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";

      const res = await fetch("/api/attest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payerAddress: targetAddress,
          memoText: result.memoPayload,
        }),
      });
      const built = await res.json();
      if (!res.ok) throw new Error(built.error || "Failed to build Memo tx");

      if (publicKey && sendTransaction) {
        const rawBytes = Uint8Array.from(
          atob(built.transactionBase64),
          (c) => c.charCodeAt(0)
        );
        const tx = Transaction.from(rawBytes);
        const sig = await sendTransaction(tx, connection);
        setAttestPreview({
          status: "SIGNED_BROADCAST",
          txSignature: sig,
          memoBytes: built.memoBytes,
          blockhash: built.blockhash,
        });
      } else {
        setAttestPreview({
          status: "BUILT_UNSIGNED",
          memoBytes: built.memoBytes,
          blockhash: built.blockhash,
        });
      }
    } catch (e) {
      setAttestPreview({
        status: `ERROR: ${e instanceof Error ? e.message : "Attestation failed"}`,
      });
    } finally {
      setAttesting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Hero Mission Bar */}
      <div className="rounded-2xl border border-borderSubtle bg-gradient-to-br from-surface via-card to-surface p-5 sm:p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-solana uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Autonomous CoinGecko MCP + Solana ReAct Agent</span>
          </div>
          <span className="text-xs text-slate-400">
            Zero blind swaps: every pool passes on-chain Mint/Freeze RPC checks
          </span>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          {PRESET_PROMPTS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setPrompt(preset.prompt);
                setBudgetUsd(preset.budget);
                setRiskProfile(preset.risk);
                void executeAgent(preset.prompt, preset.budget, preset.risk);
              }}
              className="text-xs px-3 py-1.5 rounded-lg border border-borderSubtle bg-obsidian/80 hover:border-solana/50 hover:text-solana text-slate-300 transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Natural-Language Mission Prompt
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              className="w-full rounded-xl bg-obsidian border border-borderSubtle px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-solana"
              placeholder="Ask GeckoPilot to scan Solana pools, audit token safety, and size an allocation..."
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
              Budget (USD)
            </label>
            <input
              type="number"
              min={50}
              step={50}
              value={budgetUsd}
              onChange={(e) => setBudgetUsd(Number(e.target.value) || 500)}
              className="w-full h-[62px] rounded-xl bg-obsidian border border-borderSubtle px-3 text-sm font-mono text-white focus:outline-none focus:border-solana"
            />
          </div>

          <div className="lg:col-span-3 flex flex-col justify-end gap-2">
            <div className="grid grid-cols-3 gap-1 bg-obsidian p-1 rounded-xl border border-borderSubtle">
              {(["conservative", "balanced", "aggressive"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRiskProfile(r)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                    riskProfile === r
                      ? "bg-solana text-obsidian"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={running}
              onClick={() => void executeAgent()}
              className="w-full h-10 rounded-xl bg-gradient-to-r from-solana to-gecko text-obsidian font-bold text-sm flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60 transition-all"
            >
              {running ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Running MCP Agent...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Run GeckoPilot Agent</span>
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Results Area */}
      {result && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left 7 cols: Allocations + Rejected Risk Quarantine */}
          <div className="xl:col-span-7 space-y-5">
            <div className="rounded-2xl border border-borderSubtle bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-solana" />
                  <h2 className="font-bold text-base text-white">
                    Agent Executive Brief &amp; Portfolio Plan
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  Run #{result.runId}
                </span>
              </div>

              <p className="text-sm text-slate-200 leading-relaxed mb-4 bg-obsidian/70 border border-borderSubtle rounded-xl p-3.5">
                {result.executiveSummary}
              </p>

              {/* Allocation Cards */}
              <div className="space-y-3">
                {result.allocations.map((alloc) => (
                  <div
                    key={alloc.mint}
                    className="rounded-xl border border-borderSubtle bg-card p-4 hover:border-solana/40 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded-lg bg-solana/15 text-solana font-bold text-sm border border-solana/30">
                          {alloc.symbol}
                        </span>
                        <div>
                          <div className="font-semibold text-sm text-white">
                            {alloc.poolName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {alloc.mint.slice(0, 8)}...{alloc.mint.slice(-6)} ·{" "}
                            {alloc.dex}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-base font-bold text-white font-mono">
                          {alloc.weightPct}% · ${alloc.usdAmount.toFixed(0)}
                        </div>
                        <div className="text-xs text-slate-400 font-mono">
                          Price {fmtPrice(alloc.priceUsd)} · Score{" "}
                          <span className="text-gecko font-bold">
                            {alloc.agentScore}/100
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Weight bar */}
                    <div className="w-full h-1.5 rounded-full bg-obsidian overflow-hidden mb-3">
                      <div
                        className="h-full bg-gradient-to-r from-solana to-gecko"
                        style={{ width: `${Math.min(100, alloc.weightPct)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <span>{alloc.rationale}</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                            alloc.mintAuthorityActive === false
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                              : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          }`}
                        >
                          {alloc.mintAuthorityActive === false
                            ? "Mint Revoked"
                            : "Mint Unverified"}
                        </span>
                        <a
                          href={`https://jup.ag/swap/USDC-${alloc.mint}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-solana hover:underline font-medium"
                        >
                          <span>Jupiter</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Rejected Candidates Quarantine */}
            <div className="rounded-2xl border border-borderSubtle bg-surface p-5">
              <div className="flex items-center gap-2 mb-3">
                <ShieldAlert className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm text-white">
                  Quarantined / Filtered Candidates ({result.rejected.length})
                </h3>
              </div>
              {result.rejected.length === 0 ? (
                <p className="text-xs text-slate-400">
                  All audited pools cleared the {result.riskProfile} safety thresholds.
                </p>
              ) : (
                <div className="space-y-2">
                  {result.rejected.map((rej) => (
                    <div
                      key={rej.mint}
                      className="rounded-xl bg-amber-500/5 border border-amber-500/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-amber-300">
                          {rej.symbol}
                        </span>{" "}
                        <span className="text-slate-400">({rej.poolName})</span>
                      </div>
                      <span className="text-amber-200/90">{rej.reason}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Multi-Step MCP Reasoning Trace + Solana Memo Attestation */}
          <div className="xl:col-span-5 space-y-5">
            <div className="rounded-2xl border border-borderSubtle bg-surface p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-violetAccent" />
                  <h2 className="font-bold text-base text-white">
                    Multi-Step MCP Tool Trace
                  </h2>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-md bg-violetAccent/15 text-purple-300 border border-violetAccent/30 font-mono">
                  {result.steps.length} steps
                </span>
              </div>

              <div className="space-y-3">
                {result.steps.map((step) => (
                  <div
                    key={step.step}
                    className="rounded-xl border border-borderSubtle bg-obsidian/90 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-card border border-borderSubtle text-[11px] font-bold text-solana flex items-center justify-center">
                          {step.step}
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                          {step.phase}
                        </span>
                      </div>
                      {step.latencyMs !== undefined && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {step.latencyMs}ms
                        </span>
                      )}
                    </div>
                    <div className="font-semibold text-xs text-white mb-1 flex items-center gap-1.5">
                      {step.toolName && (
                        <Cpu className="w-3.5 h-3.5 text-gecko shrink-0" />
                      )}
                      <span>{step.title}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {step.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Cryptographic Memo Attestation Card */}
            <div className="rounded-2xl border border-solana/30 bg-gradient-to-br from-surface to-card p-5">
              <div className="flex items-center gap-2 mb-2">
                <FileSignature className="w-5 h-5 text-solana" />
                <h3 className="font-bold text-sm text-white">
                  On-Chain Solana Memo Proof
                </h3>
              </div>
              <p className="text-xs text-slate-400 mb-3">
                Anchor this decision&apos;s deterministic SHA-256 digest onto Solana
                Mainnet using Memo Program{" "}
                <code className="text-slate-300">MemoSq4gq...fcHr</code>.
              </p>

              <div className="rounded-xl bg-obsidian border border-borderSubtle p-3 font-mono text-[11px] text-slate-300 break-all mb-3">
                <div className="text-slate-500 mb-1">Memo Payload:</div>
                <div>{result.memoPayload}</div>
              </div>

              <button
                type="button"
                disabled={attesting}
                onClick={() => void handleAttestOnChain()}
                className="w-full h-10 rounded-xl bg-solana/15 hover:bg-solana/25 text-solana border border-solana/40 font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                {attesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {publicKey
                    ? "Sign & Anchor Trace Memo on Solana"
                    : "Build & Verify Solana Memo Transaction"}
                </span>
              </button>

              {attestPreview && (
                <div className="mt-3 rounded-xl bg-obsidian/90 border border-solana/30 p-3 text-xs space-y-1">
                  <div className="font-semibold text-solana">
                    Status: {attestPreview.status}
                  </div>
                  {attestPreview.blockhash && (
                    <div className="text-slate-400 font-mono text-[11px]">
                      Blockhash: {attestPreview.blockhash.slice(0, 18)}... (
                      {attestPreview.memoBytes} bytes)
                    </div>
                  )}
                  {attestPreview.txSignature && (
                    <a
                      href={`https://solscan.io/tx/${attestPreview.txSignature}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-gecko hover:underline font-mono text-[11px]"
                    >
                      <span>View on Solscan: {attestPreview.txSignature.slice(0, 16)}...</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
