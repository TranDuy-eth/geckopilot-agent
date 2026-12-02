import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.VERIFY_BASE_URL || "http://127.0.0.1:3000";
const TMP_DIR = path.resolve("demo/tmp");
const OUT_MP4 = path.resolve("demo/geckopilot-demo.mp4");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function generateNarrationWav(wavPath) {
  const narration =
    "Welcome to GeckoPilot, an autonomous CoinGecko Pro MCP analyst and Solana safety agent built for Track 4 AI Agents. " +
    "On the Agent Console, GeckoPilot translates natural language mandates into multi-step Model Context Protocol tool calls. " +
    "Right now, our live CoinGecko Pro API backend is scanning trending Solana DEX pools, cross-checking macro top gainers, and auditing every SPL and Token 2022 mint directly on Solana mainnet RPC. " +
    "Let us trigger an audit preset for BONK, WIF, and Jupiter. In seconds, GeckoPilot runs five orchestrated MCP reasoning steps, verifies zero active mint authorities, checks top-10 holder concentration, and generates a risk-weighted portfolio allocation. " +
    "Below the trace, we build a cryptographic Solana Memo transaction containing the SHA-256 digest of the agent reasoning path so every decision can be permanently anchored on chain. " +
    "Switching to the Autonomous Watchdog tab, GeckoPilot continuously screens live Solana pools and new pool launches to surface high-conviction accumulation signals alongside wash-trading and thin-liquidity warnings. " +
    "Next, inside the MCP Playground, developers and external agents can inspect and invoke all six JSON-RPC 2.0 CoinGecko plus Solana tools directly against our live server endpoint. " +
    "Finally, GeckoPilot exposes a Solana Actions version 2.1.3 Agent Blink, enabling wallets and clients to trigger autonomous portfolio research and Memo attestation with one click. " +
    "Thank you for watching GeckoPilot.";

  const psScript = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = 1
try { $synth.SelectVoice('Microsoft Zira Desktop') } catch {}
$synth.SetOutputToWaveFile('${wavPath.replace(/\\/g, "\\\\")}')
$synth.Speak('${narration.replace(/'/g, "''")}')
$synth.Dispose()
`;
  const psFile = path.join(TMP_DIR, "tts.ps1");
  fs.writeFileSync(psFile, psScript, "utf8");
  execSync(`powershell -ExecutionPolicy Bypass -File "${psFile}"`, {
    stdio: "inherit",
  });
}

async function main() {
  ensureDir(TMP_DIR);

  const wavPath = path.join(TMP_DIR, "narration.wav");
  console.log("[DEMO] Generating TTS narration...");
  generateNarrationWav(wavPath);

  const durationStr = execSync(
    `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${wavPath}"`,
    { encoding: "utf8" }
  ).trim();
  const audioSec = Math.ceil(Number(durationStr) || 75);
  console.log(`[DEMO] Narration duration: ${audioSec}s`);

  const browser = await chromium.launch({
    headless: true,
    executablePath:
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: {
      dir: TMP_DIR,
      size: { width: 1920, height: 1080 },
    },
  });

  const page = await context.newPage();
  const startedAt = Date.now();

  const waitUntilSec = async (sec) => {
    const elapsed = (Date.now() - startedAt) / 1000;
    const rem = sec - elapsed;
    if (rem > 0) await page.waitForTimeout(rem * 1000);
  };

  console.log("[DEMO] Recording UI walkthrough...");
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForSelector("text=Agent Executive Brief", { timeout: 30000 });

  await waitUntilSec(14);
  await page.mouse.wheel(0, 260);

  await waitUntilSec(21);
  await page.mouse.wheel(0, -260);
  await page.click("button:has-text('Audit BONK, WIF & JUP Safety')");
  await page.waitForSelector("text=Agent Executive Brief", { timeout: 30000 });

  await waitUntilSec(34);
  await page.click("button:has-text('Build & Verify Solana Memo Transaction')");
  await page.waitForSelector("text=BUILT_UNSIGNED", { timeout: 20000 });
  await page.mouse.wheel(0, 320);

  await waitUntilSec(45);
  await page.mouse.wheel(0, -320);
  await page.click("button:has-text('Autonomous Watchdog')");
  await page.waitForSelector("text=Solana Trending Pools", { timeout: 25000 });

  await waitUntilSec(55);
  await page.mouse.wheel(0, 280);

  await waitUntilSec(61);
  await page.mouse.wheel(0, -280);
  await page.click("button:has-text('MCP Playground')");
  await page.waitForSelector("text=Invoke JSON-RPC", { timeout: 15000 });
  await page.click("button:has-text('Execute Tool')");
  await page.waitForSelector("text=safetyVerdict", { timeout: 25000 });

  await waitUntilSec(71);
  await page.click("button:has-text('Solana Blink')");
  await page.waitForSelector("text=Solana Actions v2.1.3", { timeout: 15000 });

  // Hold cleanly slightly past audio end so video does not cut off narration
  await waitUntilSec(audioSec + 1);

  const video = page.video();
  await context.close();
  await browser.close();

  const rawVideoPath = await video.path();
  console.log(`[DEMO] Raw Playwright video: ${rawVideoPath}`);

  execSync(
    `ffmpeg -y -i "${rawVideoPath}" -i "${wavPath}" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "${OUT_MP4}"`,
    { stdio: "inherit" }
  );

  console.log(`[DEMO] Final MP4 written: ${OUT_MP4}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
