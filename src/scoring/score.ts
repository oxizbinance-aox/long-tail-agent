import { ageDays, type TokenSnapshot } from "../coingecko/types.ts";

/**
 * Scoring model — computed entirely in code from API-supplied signals.
 * No ML, no LLM: every component is a transparent, unit-tested function,
 * which is what makes the agent's decisions auditable and reproducible.
 *
 * Total score is 0–100. Components (each 0–1) and weights:
 *   liquidity       0.22  log-scale depth of pool reserves
 *   volumeMomentum  0.20  24h volume change + volume/liquidity health
 *   priceMomentum   0.16  24h price change with a blow-off penalty
 *   maturity        0.16  pool age + circulating share (mcap/FDV)
 *   buyPressure     0.14  buys / (buys + sells) over 24h
 *   holders         0.12  log-scale holder count (neutral when unknown)
 */

export interface ScoreBreakdown {
  liquidity: number;
  volumeMomentum: number;
  priceMomentum: number;
  maturity: number;
  buyPressure: number;
  holders: number;
}

export interface TokenScore {
  address: string;
  symbol: string;
  /** 0–100, rounded. */
  total: number;
  components: ScoreBreakdown;
  /** Machine-readable risk flags, e.g. "LOW_LIQUIDITY". */
  riskFlags: string[];
  /** Flags that veto a buy regardless of score. */
  hardFlags: string[];
}

export const WEIGHTS: ScoreBreakdown = {
  liquidity: 0.22,
  volumeMomentum: 0.2,
  priceMomentum: 0.16,
  maturity: 0.16,
  buyPressure: 0.14,
  holders: 0.12,
};

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const logScale = (v: number, lo: number, hi: number): number =>
  clamp01((Math.log10(Math.max(v, 1)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));

export function liquidityScore(liquidityUsd: number): number {
  return logScale(liquidityUsd, 5_000, 2_000_000);
}

export function volumeMomentumScore(s: TokenSnapshot): number {
  const ratio = s.liquidityUsd > 0 ? s.volume24hUsd / s.liquidityUsd : 0;
  // Healthy turnover band: peaks at a volume/liquidity ratio of ~0.5.
  const ratioScore =
    ratio <= 0 ? 0 : ratio < 0.5 ? clamp01(ratio / 0.5) : clamp01(1 - (ratio - 0.5) / 4);
  if (s.volumeChange24hPct === null) return ratioScore;
  const changeScore = clamp01((s.volumeChange24hPct + 50) / 200); // -50% -> 0, +150% -> 1
  return 0.6 * changeScore + 0.4 * ratioScore;
}

export function priceMomentumScore(priceChange24hPct: number): number {
  const p = priceChange24hPct;
  if (p <= -20) return 0;
  if (p <= 40) return (p + 20) / 60;
  if (p <= 120) return 1 - ((p - 40) / 80) * 0.4;
  return Math.max(0.2, 0.6 - (p - 120) / 200); // blow-off tops decay
}

export function buyPressureScore(s: TokenSnapshot): number {
  const total = s.buys24h + s.sells24h;
  return total === 0 ? 0.5 : s.buys24h / total;
}

export function maturityScore(s: TokenSnapshot): number {
  const age = logScale(ageDays(s) + 1, 1, 366); // ~1 year of pool age -> 1
  const circShare =
    s.marketCapUsd !== null && s.fdvUsd !== null && s.fdvUsd > 0
      ? clamp01(s.marketCapUsd / s.fdvUsd)
      : 0.5;
  return 0.6 * age + 0.4 * circShare;
}

export function holdersScore(s: TokenSnapshot): number {
  if (s.holders === null) return 0.5; // unknown -> neutral, never invented
  return logScale(s.holders, 100, 50_000);
}

export function riskFlagsFor(s: TokenSnapshot, buyPressure: number): { flags: string[]; hard: string[] } {
  const flags: string[] = [];
  const hard: string[] = [];
  if (s.liquidityUsd < 10_000) {
    flags.push("LOW_LIQUIDITY");
    hard.push("LOW_LIQUIDITY");
  }
  if (s.priceChange24hPct > 180) {
    flags.push("BLOW_OFF_TOP");
    hard.push("BLOW_OFF_TOP");
  }
  if (buyPressure < 0.35) flags.push("SELL_PRESSURE");
  if (s.volume24hUsd < 5_000) flags.push("THIN_VOLUME");
  if (ageDays(s) < 2) flags.push("VERY_NEW");
  return { flags, hard };
}

export function scoreToken(s: TokenSnapshot): TokenScore {
  const components: ScoreBreakdown = {
    liquidity: liquidityScore(s.liquidityUsd),
    volumeMomentum: volumeMomentumScore(s),
    priceMomentum: priceMomentumScore(s.priceChange24hPct),
    maturity: maturityScore(s),
    buyPressure: buyPressureScore(s),
    holders: holdersScore(s),
  };
  const total = Math.round(
    100 *
      (components.liquidity * WEIGHTS.liquidity +
        components.volumeMomentum * WEIGHTS.volumeMomentum +
        components.priceMomentum * WEIGHTS.priceMomentum +
        components.maturity * WEIGHTS.maturity +
        components.buyPressure * WEIGHTS.buyPressure +
        components.holders * WEIGHTS.holders),
  );
  const { flags, hard } = riskFlagsFor(s, components.buyPressure);
  return { address: s.address, symbol: s.symbol, total, components, riskFlags: flags, hardFlags: hard };
}
