import type { AgentConfig } from "../config.ts";
import { FIXTURE_TOKENS } from "./fixtures.ts";
import type { CoinGeckoClient, TokenSnapshot } from "./types.ts";

/**
 * Real CoinGecko client.
 *
 * Uses the Pro API host with the hackathon Analyst key, sent ONLY via the
 * `x-cg-pro-api-key` header, read from the environment by loadConfig().
 * The response mapping targets CoinGecko's onchain (GeckoTerminal-powered)
 * endpoints for Solana pools/tokens. The exact field mapping is re-verified
 * against the Analyst plan as soon as the key arrives (Dec 5 checklist in
 * DESIGN.md); everything downstream consumes TokenSnapshot, so any fix is
 * contained in this file.
 */
export class CoinGeckoHttpClient implements CoinGeckoClient {
  private readonly config: AgentConfig;

  constructor(config: AgentConfig) {
    this.config = config;
    if (!config.coingeckoApiKey) {
      throw new Error("CoinGeckoHttpClient requires COINGECKO_API_KEY to be set.");
    }
  }

  private async get(path: string): Promise<unknown> {
    const res = await fetch(`${this.config.coingeckoBaseUrl}${path}`, {
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": this.config.coingeckoApiKey as string,
      },
    });
    if (!res.ok) {
      throw new Error(`CoinGecko request failed: ${res.status} ${path}`);
    }
    return res.json();
  }

  async listLongTailTokens(limit: number): Promise<TokenSnapshot[]> {
    // Trending Solana pools are the discovery surface for the long tail.
    const data = (await this.get(
      `/onchain/networks/solana/trending_pools?page=1`,
    )) as { data?: unknown[] };
    const pools = Array.isArray(data?.data) ? data.data : [];
    return pools.slice(0, limit).map((p) => mapPoolToSnapshot(p));
  }

  async getToken(address: string): Promise<TokenSnapshot | null> {
    try {
      const data = await this.get(`/onchain/networks/solana/tokens/${address}`);
      return mapPoolToSnapshot((data as { data?: unknown })?.data ?? data);
    } catch {
      return null;
    }
  }
}

/**
 * Map one onchain pool/token payload to the normalized snapshot.
 * Defensive by design: missing fields become null/0 rather than throwing,
 * and the scoring model treats nulls explicitly.
 */
export function mapPoolToSnapshot(raw: unknown): TokenSnapshot {
  const r = (raw ?? {}) as Record<string, any>;
  const a = (r.attributes ?? r) as Record<string, any>;
  const num = (v: unknown): number | null => {
    const n = typeof v === "string" ? Number(v) : (v as number);
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  };
  const txns = a.transactions?.h24 ?? {};
  // Verified against the live Analyst API 2026-12-12: trending_pools items
  // carry no symbol field — the base symbol is the left half of
  // attributes.name ("Punch / SOL"), attributes.address is the POOL
  // address, and the base token mint lives in
  // relationships.base_token.data.id as "solana_<mint>".
  const baseId = String(r.relationships?.base_token?.data?.id ?? "");
  const mint = baseId.startsWith("solana_") ? baseId.slice("solana_".length) : "";
  const poolName = String(a.name ?? "");
  const baseSymbol = poolName.includes(" / ") ? poolName.split(" / ")[0].trim() : "";
  return {
    id: mint || String(r.id ?? a.address ?? "unknown"),
    address: mint || String(a.address ?? r.id ?? "unknown"),
    symbol: String(a.symbol ?? (baseSymbol || "?")),
    name: String(a.symbol ? (a.name ?? a.symbol) : (baseSymbol || a.name || "Unknown")),
    priceUsd: num(a.base_token_price_usd ?? a.price_usd) ?? 0,
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    liquidityUsd: num(a.reserve_in_usd) ?? 0,
    volume24hUsd: num(a.volume_usd?.h24) ?? 0,
    volumeChange24hPct: num(a.volume_change_percentage?.h24),
    priceChange24hPct: num(a.price_change_percentage?.h24) ?? 0,
    priceChange7dPct: null,
    buys24h: num(txns.buys) ?? 0,
    sells24h: num(txns.sells) ?? 0,
    holders: num(a.holders_count),
    poolCreatedAt: (a.pool_created_at as string) ?? null,
    capturedAt: new Date().toISOString(),
  };
}

/** Deterministic PRNG (mulberry32) so mock polls are reproducible in tests. */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Mock adapter: serves the fixtures with small deterministic per-poll
 * jitter, so the agent loop, scoring, decisions, audit trail, and UI all
 * run end-to-end before the real API key arrives. Same interface as the
 * real client — swapping is a one-line config change.
 */
export class MockCoinGeckoClient implements CoinGeckoClient {
  private pollCount = 0;
  private readonly seed: number;

  constructor(seed = 42) {
    this.seed = seed;
  }

  async listLongTailTokens(limit: number): Promise<TokenSnapshot[]> {
    this.pollCount += 1;
    const rand = mulberry32(this.seed + this.pollCount);
    const now = new Date().toISOString();
    return FIXTURE_TOKENS.slice(0, limit).map((t) => {
      const priceFactor = 1 + (rand() - 0.5) * 0.06; // ±3% price drift
      const volFactor = 1 + (rand() - 0.5) * 0.2; //    ±10% volume drift
      return {
        ...t,
        priceUsd: t.priceUsd * priceFactor,
        volume24hUsd: Math.round(t.volume24hUsd * volFactor),
        capturedAt: now,
      };
    });
  }

  async getToken(address: string): Promise<TokenSnapshot | null> {
    return FIXTURE_TOKENS.find((t) => t.address === address) ?? null;
  }
}

/** Factory: real client when a key exists, mock otherwise. */
export function createCoinGeckoClient(config: AgentConfig): CoinGeckoClient {
  return config.useMockData
    ? new MockCoinGeckoClient()
    : new CoinGeckoHttpClient(config);
}
