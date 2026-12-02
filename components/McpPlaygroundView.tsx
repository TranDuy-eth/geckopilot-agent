"use client";

import React, { useEffect, useState } from "react";
import { Cpu, Loader2, Play, Server } from "lucide-react";
import type { McpToolDefinition } from "@/lib/types";

export function McpPlaygroundView() {
  const [tools, setTools] = useState<McpToolDefinition[]>([]);
  const [selectedTool, setSelectedTool] = useState<string>("inspect_solana_token");
  const [argsJson, setArgsJson] = useState<string>(
    JSON.stringify(
      { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
      null,
      2
    )
  );
  const [loading, setLoading] = useState(false);
  const [responseJson, setResponseJson] = useState<string>("");

  useEffect(() => {
    fetch("/api/mcp")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.tools)) setTools(d.tools);
      })
      .catch(() => {});
  }, []);

  function handleSelectTool(name: string) {
    setSelectedTool(name);
    if (name === "inspect_solana_token") {
      setArgsJson(
        JSON.stringify(
          { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
          null,
          2
        )
      );
    } else if (name === "inspect_solana_wallet") {
      setArgsJson(
        JSON.stringify(
          { address: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg" },
          null,
          2
        )
      );
    } else {
      setArgsJson(JSON.stringify({ limit: 5 }, null, 2));
    }
  }

  async function invokeMcp() {
    setLoading(true);
    try {
      const parsedArgs = JSON.parse(argsJson || "{}");
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: {
            name: selectedTool,
            arguments: parsedArgs,
          },
        }),
      });
      const json = await res.json();
      setResponseJson(JSON.stringify(json, null, 2));
    } catch (e) {
      setResponseJson(
        JSON.stringify(
          { error: e instanceof Error ? e.message : "Invalid JSON or MCP call failed" },
          null,
          2
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 rounded-2xl border border-borderSubtle bg-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Server className="w-5 h-5 text-solana" />
          <div>
            <h2 className="font-bold text-base text-white">
              CoinGecko + Solana MCP Server
            </h2>
            <p className="text-xs text-slate-400">
              Live JSON-RPC 2.0 endpoint at <code>POST /api/mcp</code>
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {tools.map((tool) => (
            <button
              key={tool.name}
              type="button"
              onClick={() => handleSelectTool(tool.name)}
              className={`w-full text-left rounded-xl border p-3 transition-all ${
                selectedTool === tool.name
                  ? "border-solana/50 bg-card text-white"
                  : "border-borderSubtle bg-obsidian/70 text-slate-300 hover:border-slate-600"
              }`}
            >
              <div className="font-mono text-xs font-bold text-solana flex items-center gap-1.5 mb-1">
                <Cpu className="w-3.5 h-3.5" />
                <span>{tool.name}</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {tool.description}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-7 rounded-2xl border border-borderSubtle bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-white">
            Invoke JSON-RPC <code className="text-gecko">tools/call</code>
          </h3>
          <button
            type="button"
            disabled={loading}
            onClick={() => void invokeMcp()}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-solana to-gecko text-obsidian font-bold text-xs flex items-center gap-1.5"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>Execute Tool</span>
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
            Tool Arguments (JSON)
          </label>
          <textarea
            value={argsJson}
            onChange={(e) => setArgsJson(e.target.value)}
            rows={4}
            className="w-full rounded-xl bg-obsidian border border-borderSubtle p-3 font-mono text-xs text-emerald-200 focus:outline-none focus:border-solana"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
            JSON-RPC 2.0 Response
          </label>
          <pre className="w-full max-h-[380px] overflow-auto rounded-xl bg-obsidian border border-borderSubtle p-3.5 font-mono text-[11px] text-slate-200">
            {responseJson ||
              '// Click "Execute Tool" to send a live JSON-RPC 2.0 request to /api/mcp'}
          </pre>
        </div>
      </div>
    </div>
  );
}
