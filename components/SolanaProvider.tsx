"use client";

import React, { useMemo } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";

const DEFAULT_ENDPOINT = "https://api.mainnet-beta.solana.com";

export function SolanaProvider({ children }: { children: React.ReactNode }) {
  // Empty array lets Solana Wallet Standard auto-detect Phantom, Solflare, Backpack
  const wallets = useMemo(() => [], []);

  return (
    <ConnectionProvider endpoint={DEFAULT_ENDPOINT}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
