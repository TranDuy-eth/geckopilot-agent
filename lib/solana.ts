import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { withCache } from "./cache";
import type { TokenAuditSnapshot, WalletHoldingSummary } from "./types";

export const SPL_TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
export const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);
export const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

const RPC_CANDIDATES = [
  process.env.SOLANA_RPC_URL?.trim(),
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
].filter((u): u is string => Boolean(u));

async function withSolanaRpc<T>(
  fn: (conn: Connection, endpoint: string) => Promise<T>
): Promise<{ result: T; endpoint: string }> {
  let lastError: unknown;
  for (const endpoint of RPC_CANDIDATES) {
    try {
      const conn = new Connection(endpoint, "confirmed");
      const result = await fn(conn, endpoint);
      return { result, endpoint };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All Solana RPC endpoints failed");
}

export function isValidSolanaPubkey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

export async function inspectSolanaMintOnchain(
  mintAddress: string
): Promise<Partial<TokenAuditSnapshot>> {
  if (!isValidSolanaPubkey(mintAddress)) {
    return {
      mint: mintAddress,
      mintAuthorityActive: null,
      freezeAuthorityActive: null,
      tokenProgram: "Unknown",
    };
  }

  return withCache(`sol:mint:${mintAddress}`, 90_000, async () => {
    try {
      const pubkey = new PublicKey(mintAddress);
      const { result: info } = await withSolanaRpc((conn) =>
        conn.getParsedAccountInfo(pubkey)
      );

      const ownerStr = info.value?.owner?.toBase58() ?? "";
      const tokenProgram: TokenAuditSnapshot["tokenProgram"] =
        ownerStr === TOKEN_2022_PROGRAM_ID.toBase58()
          ? "Token-2022"
          : ownerStr === SPL_TOKEN_PROGRAM_ID.toBase58()
          ? "SPL Token"
          : "Unknown";

      const parsed = (
        info.value?.data as {
          parsed?: {
            info?: {
              mintAuthority?: string | null;
              freezeAuthority?: string | null;
              decimals?: number;
              supply?: string;
            };
          };
        }
      )?.parsed?.info;

      if (!parsed) {
        return {
          mint: mintAddress,
          mintAuthorityActive: null,
          freezeAuthorityActive: null,
          tokenProgram,
        };
      }

      const decimals = parsed.decimals ?? null;
      let supplyFormatted: string | null = null;
      if (parsed.supply && decimals !== null) {
        const raw = BigInt(parsed.supply);
        const whole = raw / BigInt(10 ** decimals);
        supplyFormatted = whole.toLocaleString("en-US");
      }

      return {
        mint: mintAddress,
        mintAuthorityActive: Boolean(parsed.mintAuthority),
        freezeAuthorityActive: Boolean(parsed.freezeAuthority),
        decimals,
        supplyFormatted,
        tokenProgram,
      };
    } catch {
      return {
        mint: mintAddress,
        mintAuthorityActive: null,
        freezeAuthorityActive: null,
        tokenProgram: "Unknown",
      };
    }
  });
}

export async function inspectSolanaWalletOnchain(
  walletAddress: string
): Promise<WalletHoldingSummary> {
  if (!isValidSolanaPubkey(walletAddress)) {
    throw new Error(`Invalid Solana public key: ${walletAddress}`);
  }

  return withCache(`sol:wallet:${walletAddress}`, 30_000, async () => {
    const pubkey = new PublicKey(walletAddress);
    const { result, endpoint } = await withSolanaRpc(async (conn) => {
      const [lamports, splAccounts, token22Accounts] = await Promise.all([
        conn.getBalance(pubkey),
        conn.getParsedTokenAccountsByOwner(pubkey, {
          programId: SPL_TOKEN_PROGRAM_ID,
        }),
        conn.getParsedTokenAccountsByOwner(pubkey, {
          programId: TOKEN_2022_PROGRAM_ID,
        }),
      ]);

      const extract = (
        list: typeof splAccounts.value,
        program: "SPL Token" | "Token-2022"
      ) =>
        list
          .map((item) => {
            const info = (
              item.account.data as {
                parsed?: {
                  info?: {
                    mint?: string;
                    tokenAmount?: { uiAmount?: number; decimals?: number };
                  };
                };
              }
            )?.parsed?.info;
            return {
              mint: info?.mint ?? "",
              uiAmount: Number(info?.tokenAmount?.uiAmount ?? 0),
              decimals: Number(info?.tokenAmount?.decimals ?? 0),
              program,
            };
          })
          .filter((x) => x.mint && x.uiAmount > 0);

      const allNonZero = [
        ...extract(splAccounts.value, "SPL Token"),
        ...extract(token22Accounts.value, "Token-2022"),
      ].sort((a, b) => b.uiAmount - a.uiAmount);

      return {
        lamports,
        totalCount: splAccounts.value.length + token22Accounts.value.length,
        topTokenMints: allNonZero.slice(0, 8),
      };
    });

    return {
      address: walletAddress,
      solBalance: Number((result.lamports / LAMPORTS_PER_SOL).toFixed(6)),
      splTokenAccountsCount: result.totalCount,
      topTokenMints: result.topTokenMints,
      rpcEndpoint: endpoint,
    };
  });
}

export async function buildMemoAttestationTransaction(params: {
  payerAddress: string;
  memoText: string;
}): Promise<{
  transactionBase64: string;
  blockhash: string;
  lastValidBlockHeight: number;
  rpcEndpoint: string;
  memoBytes: number;
}> {
  if (!isValidSolanaPubkey(params.payerAddress)) {
    throw new Error("Invalid Solana wallet address");
  }

  const payer = new PublicKey(params.payerAddress);
  const memoBytes = Buffer.from(params.memoText, "utf8");
  if (memoBytes.length > 566) {
    throw new Error("Memo exceeds 566-byte Solana safety limit");
  }

  const { result, endpoint } = await withSolanaRpc(async (conn) => {
    const latest = await conn.getLatestBlockhash("confirmed");
    const tx = new Transaction({
      feePayer: payer,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    });

    tx.add(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
        data: memoBytes,
      })
    );

    const serialized = tx.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    return {
      transactionBase64: serialized.toString("base64"),
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    };
  });

  return {
    ...result,
    rpcEndpoint: endpoint,
    memoBytes: memoBytes.length,
  };
}
