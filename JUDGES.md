# GeckoPilot: Judge Guide

Track 4: AI Agents. Everything below can be checked from a browser or `curl`, with no wallet and no API key.

**Live app:** https://geckopilot-agent.vercel.app

## What it is

An agent that turns a natural-language mandate into parallel CoinGecko and Solana tool calls through its own MCP server, quarantines risky pools, and seals a SHA-256 hash of its reasoning trace into a Solana Memo transaction.

## Check it in a few minutes

1. Call `GET /api/mcp` (above). It returns the server info, including the CoinGecko `dataTier`, and the tool list. `tools/list` returns the same six tools over JSON-RPC.
2. Open the app, run a preset mandate in the ReAct console, and read the tool calls it made and the pools it quarantined (active mint or freeze authority, thin liquidity, extreme turnover, high top-10 concentration).
3. Open the Watchdog to see the live opportunity, warning and critical triggers.

```bash
curl -s https://geckopilot-agent.vercel.app/api/mcp
curl -s https://geckopilot-agent.vercel.app/api/mcp -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s https://geckopilot-agent.vercel.app/actions.json
```

## Data sources

- **CoinGecko:** CoinGecko Onchain endpoints (trending pools, new pools, token info), `/coins/top_gainers_losers`, and `/search/trending`, wrapped as MCP tools.
- **Solana:** Solana mainnet RPC for mint and freeze authority (SPL Token and Token-2022), wallet balances, a Memo-program trace attestation, and a Solana Actions v2 Blink at `/api/actions/agent`.

## What is live and what is only built

| Part | Status |
|---|---|
| MCP server with six tools on live CoinGecko and Solana data | **Live** |
| ReAct console, watchdog and Blink endpoint | **Live** |
| Memo-program trace attestation | **Built**: needs a connected wallet to sign, so it is not exercised without one |
| Automated tests | **None.** The repository has no test suite; CI runs a type check and a production build |

## Where to look in the code

- [`app/api/mcp/route.ts`](app/api/mcp/route.ts): MCP JSON-RPC server
- [`app/api/agent/run/route.ts`](app/api/agent/run/route.ts): ReAct pipeline
- [`app/api/agent/watchdog/route.ts`](app/api/agent/watchdog/route.ts): Market watchdog

## Build locally

```bash
npm ci
npx tsc --noEmit
npm run build
```

GitHub Actions runs the same steps on every push. License: MIT.
