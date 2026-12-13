# Long-Tail Agent

An autonomous agent that monitors long-tail Solana tokens with the CoinGecko
API, scores them with a transparent model computed in code, and anchors its
actions on Solana devnet with a full, tamper-evident audit trail.

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam Earn),
**AI Agents track**. See [DESIGN.md](./DESIGN.md) for the full design,
judging-criteria mapping, and build plan.

> **Safety:** this agent runs on Solana **devnet only** and never touches
> real funds. "Actions" are paper positions whose decisions are anchored
> on-chain as devnet memo transactions. The config loader refuses to run
> on any other cluster.

## How CoinGecko API is used

CoinGecko is the agent's only data source and the core of the product:

- **Discovery** — the agent polls CoinGecko's onchain endpoints for
  trending Solana pools (`/onchain/networks/solana/trending_pools`) to
  build its long-tail watchlist.
- **Scoring signals** — pool/token data from CoinGecko feeds all six
  components of the scoring model: reserve liquidity, 24h volume and
  volume change, 24h price change, pool creation time (token age),
  market cap vs. FDV (circulating share), 24h buy/sell transaction
  counts, and holder counts where the API exposes them.
- **Decision loop** — every poll → score → decision → action cycle starts
  from fresh CoinGecko data; without the API there are no scores and no
  actions.

The API key is read **only** from the `COINGECKO_API_KEY` environment
variable and sent via the `x-cg-pro-api-key` header. It is never
hardcoded, logged, or committed.

## Quick start

Requires Node.js ≥ 22 (Node 24 recommended — TypeScript runs natively,
no build step and no dependencies to install for the core).

```bash
# 1. Offline demo — no API key, no network. Runs 3 agent cycles on
#    built-in mock data and verifies the audit chain.
npm run demo

# 2. Run the test suite (33 tests: scoring, decisions, mock client,
#    config guardrails, audit-chain tamper detection, devnet tx signing,
#    full loop).
npm test

# 3. Dashboard — one agent cycle rendered to a self-contained
#    dashboard.html (score cards, component breakdowns, decisions with
#    reasons, devnet actions, audit trail). Mock data without a key,
#    live CoinGecko data with one; the page labels its source honestly.
npm run dashboard
COINGECKO_API_KEY=… npm run dashboard

# 4. Real devnet memos (optional) — create the agent wallet, fund it with
#    free devnet SOL at https://faucet.solana.com, then enable sending.
#    (The public RPC faucet no longer serves airdrops.)
npm run devnet -- setup
SOLANA_SEND_MEMOS=true COINGECKO_API_KEY=… npm run dashboard
```

With no key present, the agent automatically runs on the mock adapter
(realistic fictional long-tail fixtures in `src/coingecko/fixtures.ts`),
so the entire pipeline — scoring, decisions, audit trail — can be
explored before a key is configured.

## How it works

1. **Poll** — fetch long-tail Solana token snapshots from CoinGecko.
2. **Score** — six weighted, unit-tested components produce a 0–100
   score; hard risk flags (liquidity < $10k, price +180%/24h) veto buys.
3. **Decide** — score ≥ 72 paper-buy, ≥ 55 watch, held & < 40 exit.
   Every decision records its reasons.
4. **Act** — buys/exits become Solana **devnet** memo transactions
   embedding the decision and its audit hash. The sender
   (`src/solana/devnet.ts`) is a zero-dependency signed-transaction
   builder (Node Ed25519 + raw RPC) with a devnet-host allowlist;
   `SOLANA_SEND_MEMOS=true` switches actions from simulated to real,
   and the dashboard links each real action to the devnet explorer.
   A failed send is recorded in the audit trail, never hidden.
5. **Audit** — every step is appended to a SHA-256 hash-chained JSONL
   log; any edit to history is detectable and locatable.

## Project layout

```
src/coingecko/  API client (env-key only), mock adapter, fixtures, types
src/scoring/    the code-computed scoring model
src/agent/      agent loop + decision engine
src/solana/     simulated executor + real devnet memo sender (zero-dep)
src/dashboard.ts  one-cycle dashboard.html generator (mock or live)
src/devnet-cli.ts devnet wallet setup / balance / memo anchor test
src/audit/      hash-chained audit log + verification
src/demo.ts     offline end-to-end demo
test/           node:test suites
```

## Attribution

Powered by CoinGecko API.
