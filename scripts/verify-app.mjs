import { chromium } from "playwright-core";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://127.0.0.1:3000";

async function main() {
  // 1. Verify backend API endpoints directly
  const watchdogRes = await fetch(`${BASE_URL}/api/agent/watchdog`);
  if (!watchdogRes.ok) {
    throw new Error(`/api/agent/watchdog failed with ${watchdogRes.status}`);
  }
  const watchdogJson = await watchdogRes.json();
  console.log(
    `[API] /api/agent/watchdog -> HTTP ${watchdogRes.status}, tier=${watchdogJson.dataTier}, trendingPools=${watchdogJson.solanaTrendingPools?.length}, alerts=${watchdogJson.alerts?.length}`
  );

  const mcpRes = await fetch(`${BASE_URL}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "inspect_solana_token",
        arguments: { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
      },
    }),
  });
  if (!mcpRes.ok) throw new Error(`/api/mcp failed with ${mcpRes.status}`);
  const mcpJson = await mcpRes.json();
  console.log(
    `[API] /api/mcp (inspect_solana_token JUP) -> tier=${mcpJson.result?._meta?.dataTier}, verdict=${mcpJson.result?.structuredContent?.audit?.safetyVerdict}`
  );

  const agentRes = await fetch(`${BASE_URL}/api/agent/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Find safe high-momentum Solana tokens for $1,000",
      budgetUsd: 1000,
      riskProfile: "conservative",
    }),
  });
  if (!agentRes.ok) throw new Error(`/api/agent/run failed with ${agentRes.status}`);
  const agentJson = await agentRes.json();
  console.log(
    `[API] /api/agent/run -> tier=${agentJson.dataTier}, steps=${agentJson.steps?.length}, allocations=${agentJson.allocations?.length}, traceHash=${agentJson.traceHash?.slice(0, 12)}`
  );

  const blinkRes = await fetch(`${BASE_URL}/api/actions/agent`);
  if (!blinkRes.ok) throw new Error(`/api/actions/agent failed with ${blinkRes.status}`);
  console.log(`[API] /api/actions/agent -> HTTP ${blinkRes.status}`);

  // 2. Verify frontend rendering & zero console/page errors via Playwright
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  });

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(`PAGEERROR: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`CONSOLE: ${msg.text()}`);
  });

  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("text=Agent Executive Brief", { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: "demo/tmp/verify-console.png", fullPage: false });

  await page.click("button:has-text('Autonomous Watchdog')");
  await page.waitForSelector("text=Solana Trending Pools", { timeout: 25000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: "demo/tmp/verify-watchdog.png", fullPage: false });

  await page.click("button:has-text('MCP Playground')");
  await page.waitForSelector("text=Invoke JSON-RPC", { timeout: 15000 });
  await page.click("button:has-text('Execute Tool')");
  await page.waitForSelector("text=safetyVerdict", { timeout: 25000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "demo/tmp/verify-mcp.png", fullPage: false });

  await browser.close();

  if (errors.length > 0) {
    throw new Error(`Browser errors detected:\n${errors.join("\n")}`);
  }
  console.log("[VERIFY] Playwright zero console/page errors & screenshots captured cleanly.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
