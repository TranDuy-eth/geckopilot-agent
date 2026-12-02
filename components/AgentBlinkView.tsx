"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Zap } from "lucide-react";

export function AgentBlinkView() {
  const [origin, setOrigin] = useState("https://geckopilot-agent.vercel.app");
  const [specJson, setSpecJson] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
    fetch("/api/actions/agent")
      .then((r) => r.json())
      .then((d) => setSpecJson(JSON.stringify(d, null, 2)))
      .catch(() => {});
  }, []);

  const actionUrl = `${origin}/api/actions/agent`;
  const dialToUrl = `https://dial.to/?action=solana-action:${encodeURIComponent(
    actionUrl
  )}`;

  function copyUrl() {
    navigator.clipboard?.writeText(actionUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-6 rounded-2xl border border-borderSubtle bg-surface p-6 space-y-4">
        <div className="flex items-center gap-2 text-solana">
          <Zap className="w-5 h-5" />
          <h2 className="font-bold text-base text-white">
            Solana Actions v2.1.3 Agent Blink
          </h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Any Solana wallet or X/Dialect client can invoke GeckoPilot&apos;s
          CoinGecko Pro MCP Agent directly from a Blink URL and immediately
          receive a signed-ready Solana Memo attestation transaction sealing the
          AI reasoning SHA-256 hash on mainnet.
        </p>

        <div className="rounded-xl bg-obsidian border border-borderSubtle p-3 flex items-center justify-between gap-2">
          <code className="text-xs text-gecko break-all">{actionUrl}</code>
          <button
            type="button"
            onClick={copyUrl}
            className="shrink-0 px-2.5 py-1.5 rounded-lg bg-card border border-borderSubtle text-xs text-white flex items-center gap-1"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-solana" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <a
          href={dialToUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-solana to-gecko text-obsidian font-bold text-xs"
        >
          <span>Test Live in Dialect Blink Inspector</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="lg:col-span-6 rounded-2xl border border-borderSubtle bg-surface p-6">
        <h3 className="font-bold text-sm text-white mb-3">
          Live Action Metadata (<code className="text-solana">GET /api/actions/agent</code>)
        </h3>
        <pre className="max-h-[340px] overflow-auto rounded-xl bg-obsidian border border-borderSubtle p-3.5 font-mono text-[11px] text-slate-200">
          {specJson || "Loading Solana Action spec..."}
        </pre>
      </div>
    </div>
  );
}
