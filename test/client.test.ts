import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/config.ts";
import { MockCoinGeckoClient, mapPoolToSnapshot } from "../src/coingecko/client.ts";
import { FIXTURE_TOKENS } from "../src/coingecko/fixtures.ts";

test("no key in env -> mock mode, key is null", () => {
  const c = loadConfig({});
  assert.equal(c.coingeckoApiKey, null);
  assert.equal(c.useMockData, true);
  assert.equal(c.solanaCluster, "devnet");
});

test("key in env -> live mode; USE_MOCK_DATA can still force mock", () => {
  const live = loadConfig({ COINGECKO_API_KEY: "test-key-not-real" });
  assert.equal(live.useMockData, false);
  const forced = loadConfig({ COINGECKO_API_KEY: "test-key-not-real", USE_MOCK_DATA: "true" });
  assert.equal(forced.useMockData, true);
});

test("non-devnet cluster is refused outright", () => {
  assert.throws(() => loadConfig({ SOLANA_CLUSTER: "mainnet-beta" }), /devnet/);
});

test("mock client returns the full fixture set with valid shapes", async () => {
  const client = new MockCoinGeckoClient();
  const tokens = await client.listLongTailTokens(25);
  assert.equal(tokens.length, FIXTURE_TOKENS.length);
  for (const t of tokens) {
    assert.ok(t.address.length > 0 && t.symbol.length > 0);
    assert.ok(t.priceUsd > 0 && t.liquidityUsd >= 0 && t.volume24hUsd >= 0);
    assert.ok(t.buys24h >= 0 && t.sells24h >= 0);
  }
});

test("mock client is deterministic per poll index and drifts slightly", async () => {
  const a = new MockCoinGeckoClient(7);
  const b = new MockCoinGeckoClient(7);
  const first1 = await a.listLongTailTokens(25);
  const first2 = await b.listLongTailTokens(25);
  assert.deepEqual(first1, first2, "same seed + same poll -> identical output");
  const second = await a.listLongTailTokens(25);
  assert.notDeepEqual(
    second.map((t) => t.priceUsd),
    first1.map((t) => t.priceUsd),
    "later polls drift",
  );
  // Jitter is applied around the fixture base price (±3%), not cumulatively.
  for (let i = 0; i < first1.length; i++) {
    for (const poll of [first1, second]) {
      const drift = Math.abs(poll[i]!.priceUsd / FIXTURE_TOKENS[i]!.priceUsd - 1);
      assert.ok(drift <= 0.03 + 1e-9, "price stays within ±3% of the fixture base");
    }
  }
});

test("mock getToken finds by address and misses cleanly", async () => {
  const client = new MockCoinGeckoClient();
  const hit = await client.getToken(FIXTURE_TOKENS[0]!.address);
  assert.equal(hit?.symbol, FIXTURE_TOKENS[0]!.symbol);
  assert.equal(await client.getToken("NoSuchAddress"), null);
});

test("pool payload mapping is defensive about missing fields", () => {
  const s = mapPoolToSnapshot({ attributes: { symbol: "XYZ", name: "X Y Z" } });
  assert.equal(s.symbol, "XYZ");
  assert.equal(s.liquidityUsd, 0);
  assert.equal(s.marketCapUsd, null);
  assert.equal(s.holders, null);
});

test("real trending_pools shape: symbol from pool name, mint from relationships", () => {
  // Shape verified against the live Analyst API on 2026-12-12.
  const snap = mapPoolToSnapshot({
    id: "solana_A6KHMiFzn9AM7VKBtVP4fZNY9bCo2jP63R9dphaW1vrq",
    attributes: {
      address: "A6KHMiFzn9AM7VKBtVP4fZNY9bCo2jP63R9dphaW1vrq",
      name: "Punch / SOL",
      base_token_price_usd: "0.001",
      reserve_in_usd: "333400",
      volume_usd: { h24: "15147953" },
      price_change_percentage: { h24: "12.5" },
      transactions: { h24: { buys: 100, sells: 80 } },
      pool_created_at: "2026-12-01T00:00:00Z",
    },
    relationships: {
      base_token: { data: { id: "solana_NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump", type: "token" } },
    },
  });
  assert.equal(snap.symbol, "Punch");
  assert.equal(snap.name, "Punch");
  assert.equal(snap.address, "NV2RYH954cTJ3ckFUpvfqaQXU4ARqqDH3562nFSpump");
  assert.equal(snap.liquidityUsd, 333400);
});
