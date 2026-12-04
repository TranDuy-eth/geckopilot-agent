# GeckoPilot · Autonomous CoinGecko MCP + Solana AI Agent

[![CI](https://github.com/TranDuy-eth/geckopilot-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/TranDuy-eth/geckopilot-agent/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**For judges:** [Judge guide (`JUDGES.md`)](JUDGES.md) · [Live app](https://geckopilot-agent.vercel.app)

Built for **Long Tail: A CoinGecko API Hackathon on Solana — Track 4 (AI Agents)**.

GeckoPilot is an autonomous multi-step AI Research & Execution Agent powered by a standards-compliant **CoinGecko + Solana Model Context Protocol (MCP) Server** (`POST /api/mcp`), **live Solana mainnet RPC inspection**, and **cryptographic Solana Memo trace attestation** (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`).

## Core Capabilities

1. **Standards-Compliant MCP JSON-RPC 2.0 Server (`/api/mcp`)**
   - Supports `initialize`, `tools/list`, and `tools/call`.
   - Exposes 6 live tools bridging CoinGecko Pro/Analyst API + Solana RPC:
     - `scan_solana_trending_pools` (`/onchain/networks/solana/trending_pools`)
     - `scan_solana_new_pools` (`/onchain/networks/solana/new_pools`)
     - `inspect_solana_token` (`/onchain/networks/solana/tokens/{mint}/info` + Solana `getParsedAccountInfo` Mint/Freeze Authority check)
     - `get_top_gainers_losers` (`/coins/top_gainers_losers` Pro endpoint with automatic fallback)
     - `get_trending_coins` (`/search/trending`)
     - `inspect_solana_wallet` (Live SOL + SPL Token + Token-2022 balances)

2. **Multi-Step ReAct Reasoning Console (`POST /api/agent/run`)**
   - Decomposes natural-language investment or security prompts into parallel MCP tool invocations.
   - Quarantines unsafe pools (active mint/freeze authority, thin liquidity, extreme turnover churn, excessive top-10 concentration).
   - Outputs deterministic risk-weighted portfolio sizing and seals a SHA-256 `traceHash` into a Solana Memo transaction (`/api/attest`).

3. **Autonomous Market Watchdog (`GET /api/agent/watchdog`)**
   - Continuously screens Solana trending pools, newly launched pools, and global 24h top gainers to emit real-time `OPPORTUNITY`, `WARNING`, and `CRITICAL` triggers.

4. **Solana Actions v2.1.3 Agent Blink (`GET/POST /api/actions/agent`, `/actions.json`)**
   - Lets any Solana wallet/Blink client run GeckoPilot directly and receive an atomic Memo attestation transaction.

## Architecture

```text
User Prompt / Blink / MCP Client
        │
        ▼
Next.js Agent Engine (/api/agent/run, /api/mcp, /api/actions/agent)
   ├── CoinGecko Pro/Analyst API (x-cg-pro-api-key, server-side only)
   │     ├── /onchain/networks/solana/trending_pools
   │     ├── /onchain/networks/solana/new_pools
   │     ├── /onchain/networks/solana/tokens/{mint}/info
   │     ├── /coins/top_gainers_losers
   │     └── /search/trending
   └── Solana Mainnet RPC (@solana/web3.js)
         ├── SPL Token & Token-2022 Mint/Freeze Authority Audit
         ├── Wallet SOL + Token Account Inspection
         └── MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr Attestation Tx
```

## Quick Start

```bash
npm install
cp .env.example .env.local
# Add COINGECKO_API_KEY and COINGECKO_API_TIER=pro in .env.local
npm run dev
```

Open `http://localhost:3000`.
