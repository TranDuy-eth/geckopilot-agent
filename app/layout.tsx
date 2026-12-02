import type { Metadata } from "next";
import { SolanaProvider } from "@/components/SolanaProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "GeckoPilot · Autonomous CoinGecko MCP + Solana AI Agent",
  description:
    "Multi-step CoinGecko Pro MCP reasoning engine with live Solana SPL/Token-2022 RPC safety verification and on-chain Memo attestation.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-obsidian text-slate-100 antialiased">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
