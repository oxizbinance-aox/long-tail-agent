/**
 * Dashboard generator — runs one agent cycle and writes a self-contained
 * dashboard.html (no build step, no external assets) showing every token
 * the agent polled, its transparent score breakdown, the decision and its
 * reasons, the devnet memo actions, and the hash-chained audit trail.
 *
 *   node src/dashboard.ts            # mock data when no API key is set
 *   COINGECKO_API_KEY=… node src/dashboard.ts   # live CoinGecko data
 *
 * The page labels its data source honestly: DEMO DATA for fixtures,
 * LIVE for the real CoinGecko client, and SIMULATED vs REAL next to
 * every devnet action (real ones link to the devnet explorer).
 * SOLANA_SEND_MEMOS=true enables real signed devnet memo transactions.
 */
import { writeFileSync } from "node:fs";
import { AuditLog, verifyChain } from "./audit/auditLog.ts";
import { Agent } from "./agent/loop.ts";
import { createCoinGeckoClient } from "./coingecko/client.ts";
import { loadConfig } from "./config.ts";
import { scoreToken, WEIGHTS } from "./scoring/score.ts";
import { DevnetActionExecutor, type ActionExecutor } from "./solana/actions.ts";
import { DevnetRpc, RealDevnetExecutor, loadOrCreateKeypair } from "./solana/devnet.ts";

const esc = (s: unknown): string =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );

const config = loadConfig();
const client = createCoinGeckoClient(config);
const audit = new AuditLog();
let executor: ActionExecutor = new DevnetActionExecutor();
let walletNote = "actions simulated (set SOLANA_SEND_MEMOS=true for real devnet memos)";
if (config.solanaSendMemos) {
  const { keypair } = loadOrCreateKeypair(config.solanaKeypairPath);
  executor = new RealDevnetExecutor(new DevnetRpc(config.solanaRpcUrl), keypair);
  walletNote = `real devnet memos from ${keypair.address}`;
}
const agent = new Agent(client, executor, audit);

// One poll, one cycle: the dashboard renders exactly what the agent saw.
const summary = await agent.runCycle();
const tokens = summary.tokens;
const chain = verifyChain(audit.entries);
const generatedAt = new Date().toISOString();
const sourceLabel = config.useMockData
  ? "DEMO DATA — mock CoinGecko fixtures (set COINGECKO_API_KEY for live data)"
  : "LIVE — CoinGecko API";

const decisionByAddress = new Map(summary.decisions.map((d) => [d.address, d]));
const rows = tokens
  .map((t) => ({ token: t, score: scoreToken(t), decision: decisionByAddress.get(t.address) }))
  .sort((a, b) => b.score.total - a.score.total);

const kindClass: Record<string, string> = {
  PAPER_BUY: "buy",
  PAPER_EXIT: "exit",
  WATCH: "watch",
  IGNORE: "ignore",
};

const componentBars = (components: Record<string, number>): string =>
  Object.entries(components)
    .map(
      ([name, value]) => `
        <div class="comp"><span>${esc(name)} ${(WEIGHTS[name as keyof typeof WEIGHTS] * 100).toFixed(0)}%</span>
        <div class="bar"><i style="width:${Math.round(value * 100)}%"></i></div>
        <b>${value.toFixed(2)}</b></div>`,
    )
    .join("");

const tokenCards = rows
  .map(({ token, score, decision }) => {
    const kind = decision?.kind ?? "IGNORE";
    return `
    <article class="card">
      <header>
        <div><h3>${esc(token.symbol)}</h3><p>${esc(token.name)}</p></div>
        <div class="score ${kindClass[kind]}">${score.total}<small>/100</small></div>
      </header>
      <div class="badge ${kindClass[kind]}">${esc(kind.replace("_", " "))}</div>
      ${score.riskFlags.length ? `<div class="flags">${score.riskFlags.map((f) => `<span>${esc(f)}</span>`).join("")}</div>` : ""}
      <dl>
        <div><dt>Price</dt><dd>$${token.priceUsd.toPrecision(4)}</dd></div>
        <div><dt>Liquidity</dt><dd>$${Math.round(token.liquidityUsd).toLocaleString("en-US")}</dd></div>
        <div><dt>Volume 24h</dt><dd>$${Math.round(token.volume24hUsd).toLocaleString("en-US")}</dd></div>
        <div><dt>Price 24h</dt><dd>${token.priceChange24hPct.toFixed(1)}%</dd></div>
        <div><dt>Buys / Sells</dt><dd>${token.buys24h} / ${token.sells24h}</dd></div>
        <div><dt>Holders</dt><dd>${token.holders === null ? "unknown" : token.holders.toLocaleString("en-US")}</dd></div>
      </dl>
      ${componentBars(score.components)}
      <p class="reasons">${(decision?.reasons ?? []).map(esc).join(" · ")}</p>
    </article>`;
  })
  .join("");

const actionRows = summary.actions.length
  ? summary.actions
      .map(
        (a) => `<tr><td>${esc(a.kind)}</td><td>${esc(a.symbol)}</td>
          <td>$${a.notionalUsd} paper</td><td>devnet${a.simulated ? " (simulated)" : ""}</td>
          <td class="mono">${a.explorerUrl ? `<a href="${esc(a.explorerUrl)}">${esc(a.signature.slice(0, 16))}…</a>` : `${esc(a.signature.slice(0, 16))}…`}</td></tr>`,
      )
      .join("")
  : `<tr><td colspan="5">No buy/exit actions this cycle.</td></tr>`;

const auditRows = audit.entries
  .map(
    (e) => `<tr><td>${e.seq}</td><td>${esc(e.kind)}</td>
      <td class="mono">${esc(e.hash.slice(0, 12))}…</td>
      <td class="mono">${esc(e.prevHash.slice(0, 12))}…</td></tr>`,
  )
  .join("");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Long Tail Agent — Dashboard</title>
<style>
  :root{color-scheme:dark;--bg:#0b0f14;--panel:#131a22;--line:#22303d;--text:#e8f0f2;--muted:#93a7b4;--buy:#2ee6a8;--watch:#ffd166;--exit:#ff7a90;--ignore:#7d8b96}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
  main{max-width:1180px;margin:0 auto;padding:32px 20px 56px}
  h1{font-size:32px;margin:0 0 4px}.sub{color:var(--muted);margin:0 0 8px}
  .source{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:4px 12px;color:var(--watch);font-size:13px;margin-bottom:24px}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:28px}
  .stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}
  .stat b{font-size:26px;display:block}.stat span{color:var(--muted);font-size:13px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px}
  .card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:18px}
  .card header{display:flex;justify-content:space-between;align-items:start}
  .card h3{margin:0;font-size:20px}.card header p{margin:2px 0 0;color:var(--muted);font-size:13px}
  .score{font-size:30px;font-weight:700}.score small{font-size:13px;color:var(--muted)}
  .buy{color:var(--buy)}.watch{color:var(--watch)}.exit{color:var(--exit)}.ignore{color:var(--ignore)}
  .badge{display:inline-block;margin:10px 0;padding:3px 10px;border:1px solid currentColor;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.04em}
  .flags span{display:inline-block;background:#3a1620;color:var(--exit);border-radius:6px;padding:2px 8px;font-size:11px;margin:0 6px 8px 0}
  dl{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin:8px 0 14px}
  dt{color:var(--muted);font-size:12px}dd{margin:0;font-weight:600}
  .comp{display:grid;grid-template-columns:118px 1fr 36px;gap:8px;align-items:center;font-size:12px;color:var(--muted);margin:4px 0}
  .bar{background:#0b0f14;border-radius:99px;height:7px;overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,#2ee6a8,#37b6ff)}
  .reasons{color:var(--muted);font-size:13px;margin:12px 0 0}
  h2{margin:36px 0 12px}table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden}
  th,td{text-align:left;padding:10px 14px;border-bottom:1px solid var(--line);font-size:14px}th{color:var(--muted);font-weight:600}
  .mono{font-family:ui-monospace,monospace;font-size:12px}footer{color:var(--muted);font-size:13px;margin-top:32px}
</style></head><body><main>
  <h1>Long Tail Agent</h1>
  <p class="sub">Autonomous long-tail Solana token monitor — transparent in-code scoring, paper decisions, devnet-only actions, hash-chained audit trail. Powered by CoinGecko API.</p>
  <div class="source">${esc(sourceLabel)} · ${esc(walletNote)} · generated ${esc(generatedAt)}</div>
  ${summary.actionErrors.length ? `<p class="source">action send failures: ${summary.actionErrors.map(esc).join("; ")}</p>` : ""}
  <section class="stats">
    <div class="stat"><b>${summary.polled}</b><span>tokens polled</span></div>
    <div class="stat"><b>${summary.decisions.filter((d) => d.kind === "PAPER_BUY").length}</b><span>paper buys</span></div>
    <div class="stat"><b>${summary.decisions.filter((d) => d.kind === "WATCH").length}</b><span>watch</span></div>
    <div class="stat"><b>${agent.held.size}</b><span>held paper positions</span></div>
    <div class="stat"><b>${audit.entries.length}</b><span>audit entries · chain ${chain.ok ? "valid ✓" : "BROKEN ✗"}</span></div>
  </section>
  <div class="grid">${tokenCards}</div>
  <h2>Devnet actions</h2>
  <table><tr><th>Action</th><th>Token</th><th>Size</th><th>Cluster</th><th>Signature</th></tr>${actionRows}</table>
  <h2>Audit trail (SHA-256 hash chain)</h2>
  <table><tr><th>#</th><th>Kind</th><th>Hash</th><th>Prev</th></tr>${auditRows}</table>
  <footer>Safety: Solana devnet only — paper positions, no real funds, config refuses any non-devnet cluster. Scores are computed in code from CoinGecko signals; no LLM decides trades. Hard vetoes: liquidity &lt; $10k, 24h pump &gt; +180%.</footer>
</main></body></html>`;

const out = new URL("../dashboard.html", import.meta.url);
writeFileSync(out, html);
console.log(
  `dashboard.html written: ${summary.polled} tokens, ${summary.actions.length} actions, ` +
    `audit chain ${chain.ok ? "valid" : "BROKEN"}, source=${config.useMockData ? "mock" : "live"}`,
);
