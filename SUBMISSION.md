# Superteam Earn Hackathon Submission Cheat Sheet (Track 4: AI Agents)

- **Project Name:** GeckoPilot
- **One-Line Pitch:** Autonomous CoinGecko Pro MCP Analyst & Solana Safety Agent that decomposes natural-language trading mandates into multi-step on-chain tool calls, quarantines rug risks, and anchors SHA-256 reasoning traces via Solana Memo.
- **Track:** Track 4 — AI Agents (Long Tail: A CoinGecko API Hackathon on Solana)
- **Live Demo URL:** https://geckopilot-agent.vercel.app (updating after Vercel deploy)
- **GitHub Repository:** https://github.com/TranDuy-eth/geckopilot-agent
- **Demo Video File:** `demo/geckopilot-demo.mp4`

## Form Answers

- **What role does CoinGecko API play in your project?**
  GeckoPilot wraps CoinGecko Pro/Analyst API endpoints (`/onchain/networks/solana/trending_pools`, `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/tokens/{mint}/info`, `/coins/top_gainers_losers`, `/search/trending`) inside a live JSON-RPC 2.0 MCP server (`POST /api/mcp`) and autonomous ReAct pipeline. It extracts real-time liquidity depth, 24h volume, buy/sell pressure, top-10 holder concentration, and GT trust scores to prevent the AI agent from recommending illiquid or wash-traded Solana tokens.

- **How does your project use Solana?**
  1. Every token candidate returned by CoinGecko MCP tools is cross-verified live on Solana Mainnet RPC (`getParsedAccountInfo`) across both SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and Token-2022 (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) programs to detect active `mintAuthority` or `freezeAuthority`.
  2. Connected Solana wallets (`@solana/wallet-adapter-react`) inspect real SOL + token holdings (`getParsedTokenAccountsByOwner`) and can sign a Solana Memo transaction (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) embedding the deterministic SHA-256 hash of the agent's reasoning trace.
  3. Includes a Solana Actions v2.1.3 Blink endpoint (`/api/actions/agent` + `/actions.json`).
