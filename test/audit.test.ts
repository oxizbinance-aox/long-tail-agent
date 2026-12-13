import assert from "node:assert/strict";
import { test } from "node:test";
import { AuditLog, parseJsonl, verifyChain } from "../src/audit/auditLog.ts";
import { MockCoinGeckoClient } from "../src/coingecko/client.ts";
import { Agent } from "../src/agent/loop.ts";
import { DevnetActionExecutor, buildMemo } from "../src/solana/actions.ts";
import { decide } from "../src/agent/decisions.ts";

test("hash chain verifies for an untouched log", () => {
  const log = new AuditLog();
  log.append("poll", { count: 8 });
  log.append("score", { symbol: "AFROG", total: 74 });
  log.append("decision", { symbol: "AFROG", kind: "PAPER_BUY" });
  assert.deepEqual(verifyChain(log.entries), { ok: true });
  assert.equal(log.entries[0]!.prevHash, "GENESIS");
  assert.equal(log.entries[1]!.prevHash, log.entries[0]!.hash);
});

test("tampering with history is detected at the edited entry", () => {
  const log = new AuditLog();
  log.append("poll", { count: 8 });
  log.append("score", { symbol: "AFROG", total: 74 });
  log.append("decision", { symbol: "AFROG", kind: "PAPER_BUY" });
  const tampered = parseJsonl(log.toJsonl());
  (tampered[1]!.payload as Record<string, unknown>).total = 99; // rewrite history
  const result = verifyChain(tampered);
  assert.equal(result.ok, false);
  assert.equal(result.brokenAtSeq, 2);
});

test("JSONL round-trip preserves a valid chain", () => {
  const log = new AuditLog();
  log.append("poll", { count: 3 });
  log.append("action", { kind: "PAPER_BUY", symbol: "AFROG" });
  const parsed = parseJsonl(log.toJsonl());
  assert.equal(parsed.length, 2);
  assert.deepEqual(verifyChain(parsed), { ok: true });
});

test("executor only acts on buys/exits and builds an anchored memo", () => {
  const exec = new DevnetActionExecutor();
  const buy = decide(
    {
      address: "Addr111",
      symbol: "FAKE",
      total: 90,
      components: { liquidity: 0, volumeMomentum: 0, priceMomentum: 0, maturity: 0, buyPressure: 0, holders: 0 },
      riskFlags: [],
      hardFlags: [],
    },
    false,
  );
  const rec = exec.execute(buy, "abc123hash");
  assert.ok(rec);
  assert.equal(rec.cluster, "devnet");
  assert.equal(rec.simulated, true);
  const memo = JSON.parse(rec.memo) as Record<string, unknown>;
  assert.equal(memo.audit, "abc123hash");
  assert.equal(memo.action, "PAPER_BUY");
  const watch = { ...buy, kind: "WATCH" as const };
  assert.equal(exec.execute(watch, "x"), null);
  assert.ok(buildMemo(buy, "h").includes('"app":"long-tail-agent"'));
});

test("full agent cycle on mock data produces a valid audit trail", async () => {
  const audit = new AuditLog();
  const agent = new Agent(new MockCoinGeckoClient(), new DevnetActionExecutor(), audit);
  const summary = await agent.runCycle();
  assert.equal(summary.polled, 8);
  assert.equal(summary.decisions.length, 8);
  // 1 poll + 8 scores + 8 decisions + 1 entry per action
  assert.equal(audit.entries.length, 1 + 16 + summary.actions.length);
  assert.deepEqual(verifyChain(audit.entries), { ok: true });
  for (const a of summary.actions) {
    assert.equal(a.cluster, "devnet");
    assert.ok(agent.held.has(a.address) || a.kind === "PAPER_EXIT");
  }
});
