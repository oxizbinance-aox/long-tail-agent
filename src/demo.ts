/**
 * Offline demo: runs the full agent loop against mock CoinGecko data.
 *   npm run demo
 * No API key and no network needed. Prints each cycle's decisions and
 * verifies the audit chain at the end.
 */
import { AuditLog, verifyChain } from "./audit/auditLog.ts";
import { MockCoinGeckoClient } from "./coingecko/client.ts";
import { Agent } from "./agent/loop.ts";
import { DevnetActionExecutor } from "./solana/actions.ts";

const audit = new AuditLog();
const agent = new Agent(new MockCoinGeckoClient(), new DevnetActionExecutor(), audit);

for (let cycle = 1; cycle <= 3; cycle++) {
  const summary = await agent.runCycle();
  console.log(`\n— Cycle ${cycle}: polled ${summary.polled} tokens`);
  for (const d of summary.decisions) {
    console.log(`  ${d.symbol.padEnd(6)} score=${String(d.score).padStart(3)}  ${d.kind}`);
  }
  for (const a of summary.actions) {
    console.log(`  ACTION ${a.kind} ${a.symbol} (devnet, simulated) sig=${a.signature.slice(0, 16)}…`);
  }
}

const check = verifyChain(audit.entries);
console.log(`\nAudit trail: ${audit.entries.length} entries, chain valid = ${check.ok}`);
console.log(`Held paper positions: ${[...agent.held].length}`);
