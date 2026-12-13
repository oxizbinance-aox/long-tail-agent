import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXTURE_TOKENS } from "../src/coingecko/fixtures.ts";
import type { TokenSnapshot } from "../src/coingecko/types.ts";
import {
  buyPressureScore,
  holdersScore,
  liquidityScore,
  priceMomentumScore,
  scoreToken,
} from "../src/scoring/score.ts";

const bySymbol = (sym: string): TokenSnapshot =>
  FIXTURE_TOKENS.find((t) => t.symbol === sym) as TokenSnapshot;

test("liquidity score hits its scale endpoints", () => {
  assert.equal(liquidityScore(5_000), 0);
  assert.equal(liquidityScore(2_000_000), 1);
  assert.equal(liquidityScore(0), 0);
});

test("price momentum: linear zone, peak, and blow-off decay", () => {
  assert.equal(priceMomentumScore(-20), 0);
  assert.equal(priceMomentumScore(-60), 0);
  assert.equal(priceMomentumScore(40), 1);
  assert.ok(Math.abs(priceMomentumScore(0) - 1 / 3) < 1e-9);
  assert.ok(priceMomentumScore(212) <= 0.2 + 1e-9, "blow-off tops are penalized");
  assert.ok(priceMomentumScore(80) < 1 && priceMomentumScore(80) > 0.6);
});

test("buy pressure is neutral with no transactions", () => {
  assert.equal(buyPressureScore({ ...bySymbol("DUST"), buys24h: 0, sells24h: 0 }), 0.5);
  assert.ok(buyPressureScore(bySymbol("SQUID")) < 0.35);
});

test("holders score is neutral when the API does not expose holders", () => {
  assert.equal(holdersScore({ ...bySymbol("DUST"), holders: null }), 0.5);
});

test("every fixture scores within 0..100 and scoring is deterministic", () => {
  for (const t of FIXTURE_TOKENS) {
    const a = scoreToken(t);
    const b = scoreToken(t);
    assert.ok(a.total >= 0 && a.total <= 100, `${t.symbol} total in range`);
    assert.deepEqual(a, b, `${t.symbol} deterministic`);
  }
});

test("healthy fixture (AFROG) lands in buy territory", () => {
  const s = scoreToken(bySymbol("AFROG"));
  assert.ok(s.total >= 72, `AFROG total ${s.total} >= 72`);
  assert.deepEqual(s.hardFlags, []);
});

test("blow-off fixture (MELN) is hard-flagged", () => {
  const s = scoreToken(bySymbol("MELN"));
  assert.ok(s.hardFlags.includes("BLOW_OFF_TOP"));
});

test("dead fixture (DUST) is hard-flagged for low liquidity", () => {
  const s = scoreToken(bySymbol("DUST"));
  assert.ok(s.hardFlags.includes("LOW_LIQUIDITY"));
  assert.ok(s.riskFlags.includes("THIN_VOLUME"));
});

test("new-pool fixture (PUPX) carries the VERY_NEW flag", () => {
  assert.ok(scoreToken(bySymbol("PUPX")).riskFlags.includes("VERY_NEW"));
});

test("sell-pressure fixture (SQUID) is flagged but not vetoed", () => {
  const s = scoreToken(bySymbol("SQUID"));
  assert.ok(s.riskFlags.includes("SELL_PRESSURE"));
  assert.deepEqual(s.hardFlags, []);
});
