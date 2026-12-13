import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../src/agent/decisions.ts";
import type { TokenScore } from "../src/scoring/score.ts";

function fakeScore(total: number, hardFlags: string[] = []): TokenScore {
  return {
    address: "Addr111",
    symbol: "FAKE",
    total,
    components: {
      liquidity: 0,
      volumeMomentum: 0,
      priceMomentum: 0,
      maturity: 0,
      buyPressure: 0,
      holders: 0,
    },
    riskFlags: hardFlags,
    hardFlags,
  };
}

test("score >= 72 buys", () => {
  assert.equal(decide(fakeScore(72), false).kind, "PAPER_BUY");
  assert.equal(decide(fakeScore(95), false).kind, "PAPER_BUY");
});

test("55..71 watches, below ignores", () => {
  assert.equal(decide(fakeScore(55), false).kind, "WATCH");
  assert.equal(decide(fakeScore(71), false).kind, "WATCH");
  assert.equal(decide(fakeScore(54), false).kind, "IGNORE");
});

test("hard risk flags veto any buy", () => {
  const d = decide(fakeScore(98, ["LOW_LIQUIDITY"]), false);
  assert.equal(d.kind, "IGNORE");
  assert.ok(d.reasons.join(" ").includes("LOW_LIQUIDITY"));
});

test("held position exits below 40, holds above it", () => {
  assert.equal(decide(fakeScore(39), true).kind, "PAPER_EXIT");
  assert.equal(decide(fakeScore(40), true).kind, "IGNORE");
  assert.equal(decide(fakeScore(80), true).kind, "PAPER_BUY");
});

test("hard flags also veto an exit decision (position simply ignored)", () => {
  assert.equal(decide(fakeScore(10, ["BLOW_OFF_TOP"]), true).kind, "IGNORE");
});
