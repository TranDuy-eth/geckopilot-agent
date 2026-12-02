"use client";

import React from "react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { Bot, Cpu, Radio, ShieldCheck, Zap } from "lucide-react";
import type { DataTier } from "@/lib/types";

export type ActiveTab = "console" | "watchdog" | "mcp" | "blink";

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  dataTier: DataTier | null;
}

export function Header({ activeTab, setActiveTab, dataTier }: HeaderProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: "console", label: "Agent Console", icon: <Bot className="w-4 h-4" /> },
    { id: "watchdog", label: "Autonomous Watchdog", icon: <Radio className="w-4 h-4" /> },
    { id: "mcp", label: "MCP Playground", icon: <Cpu className="w-4 h-4" /> },
    { id: "blink", label: "Solana Blink", icon: <Zap className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-borderSubtle bg-obsidian/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-solana/20 via-gecko/20 to-violetAccent/20 border border-solana/40 flex items-center justify-center">
            <Bot className="w-5 h-5 text-solana" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base tracking-tight text-white">
                GeckoPilot
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-solana/15 text-solana border border-solana/30">
                Track 4 · AI Agents
              </span>
            </div>
            <p className="text-xs text-slate-400">
              CoinGecko MCP Autonomous Analyst &amp; Solana Memo Attestation
            </p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5 bg-surface p-1 rounded-xl border border-borderSubtle">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? "bg-card text-solana border border-solana/30 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-card/50"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          {dataTier && (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gecko/10 border border-gecko/30 text-[11px] font-semibold text-gecko">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{dataTier}</span>
            </div>
          )}
          <WalletMultiButton />
        </div>
      </div>
    </header>
  );
}
