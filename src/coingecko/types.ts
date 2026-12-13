/**
 * Normalized token snapshot — the single shape the whole agent works with.
 * Both the real CoinGecko client and the mock adapter produce these, so the
 * scoring model, decision engine, and UI never care where data came from.
 *
 * Field provenance (CoinGecko API, onchain/GeckoTerminal-powered endpoints):
 * - liquidity / volume / txns / pool age: /onchain/networks/solana/pools/*
 * - price / market cap / FDV:            /onchain token info + simple/price
 * - holders:                             token info endpoint (where exposed)
 * Exact endpoint mapping is verified against the Analyst plan the moment the
 * hackathon API key arrives; the normalized shape below is the contract.
 */
export interface TokenSnapshot {
  /** CoinGecko token id (or mint address when id is unavailable). */
  id: string;
  /** Solana mint address. */
  address: string;
  symbol: string;
  name: string;
  priceUsd: number;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  /** Total reserve liquidity in USD across the token's pools. */
  liquidityUsd: number;
  volume24hUsd: number;
  /** 24h volume change in percent, when the API exposes it. */
  volumeChange24hPct: number | null;
  priceChange24hPct: number;
  priceChange7dPct: number | null;
  /** On-chain transaction counts over the last 24h (all pools). */
  buys24h: number;
  sells24h: number;
  /** Holder count when exposed by the API, otherwise null. */
  holders: number | null;
  /** ISO timestamp of the earliest pool creation — the token's age signal. */
  poolCreatedAt: string | null;
  /** ISO timestamp when this snapshot was captured. */
  capturedAt: string;
}

/** Age of the token in whole days, derived from its earliest pool. */
export function ageDays(s: TokenSnapshot, now = new Date(s.capturedAt)): number {
  if (!s.poolCreatedAt) return 0;
  const ms = now.getTime() - new Date(s.poolCreatedAt).getTime();
  return Math.max(0, Math.floor(ms / 86_400_000));
}

/** Read-only source of long-tail Solana token snapshots. */
export interface CoinGeckoClient {
  /** Trending / high-activity long-tail Solana tokens, best first. */
  listLongTailTokens(limit: number): Promise<TokenSnapshot[]>;
  /** One token by mint address, or null when unknown. */
  getToken(address: string): Promise<TokenSnapshot | null>;
}
