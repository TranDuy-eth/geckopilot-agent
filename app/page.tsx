"use client";

import React, { useState } from "react";
import { AgentBlinkView } from "@/components/AgentBlinkView";
import { AgentConsoleView } from "@/components/AgentConsoleView";
import { Header, type ActiveTab } from "@/components/Header";
import { McpPlaygroundView } from "@/components/McpPlaygroundView";
import { WatchdogView } from "@/components/WatchdogView";
import type { DataTier } from "@/lib/types";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("console");
  const [dataTier, setDataTier] = useState<DataTier | null>(null);

  return (
    <div className="min-h-screen flex flex-col bg-obsidian">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        dataTier={dataTier}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "console" && (
          <AgentConsoleView onTierUpdate={(t) => setDataTier(t)} />
        )}
        {activeTab === "watchdog" && (
          <WatchdogView onTierUpdate={(t) => setDataTier(t)} />
        )}
        {activeTab === "mcp" && <McpPlaygroundView />}
        {activeTab === "blink" && <AgentBlinkView />}
      </main>

      <footer className="border-t border-borderSubtle bg-surface/60 py-4 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            GeckoPilot AI Agent · Built for Long Tail: A CoinGecko API Hackathon on
            Solana (Track 4: AI Agents)
          </span>
          <span>
            Powered by CoinGecko Pro/Onchain API + Solana Web3.js &amp; Memo Program
          </span>
        </div>
      </footer>
    </div>
  );
}
