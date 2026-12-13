# Superteam submission draft — Long Tail: CoinGecko API Hackathon on Solana

**Track:** AI Agents
**Deadline:** Dec 15, 2026, 23:59 UTC (Dec 16, 06:59 WIB)

## Project name
Long Tail Agent

## One-liner
An autonomous agent that monitors long-tail Solana tokens with the
CoinGecko API, scores them with a transparent in-code model, and anchors
its paper decisions on Solana devnet with a tamper-evident audit trail.

## Description (form-ready)

Thousands of Solana tokens sit in the "long tail": real liquidity and real
volume, but too small for mainstream dashboards and too numerous for a
human to watch — and exactly where retail users get hurt by thin
liquidity, blow-off tops, and wash volume.

Long Tail Agent runs the full autonomous loop, with CoinGecko as its only
data source:

1. **Poll** — CoinGecko onchain trending Solana pools
   (`/onchain/networks/solana/trending_pools`) build the watchlist.
2. **Score** — six weighted, unit-tested components computed in code
   (liquidity, volume momentum, price momentum, maturity, buy pressure,
   holders) produce a 0–100 score. No LLM decides anything; missing
   signals (e.g. holders) score neutral, never invented.
3. **Decide** — explicit thresholds: ≥72 paper-buy, ≥55 watch, held & <40
   exit. Hard risk vetoes (liquidity < $10k, 24h pump > +180%) block buys
   at any score. Every decision carries human-readable reasons.
4. **Act** — buys/exits are anchored as signed Solana **devnet** memo
   transactions embedding the decision and its audit hash (zero-dependency
   sender, devnet-host allowlist — the config refuses any non-devnet
   cluster). Positions are paper positions; no real funds exist anywhere
   in the system.
5. **Audit** — every poll, score, decision, and action is appended to a
   SHA-256 hash-chained log; editing history breaks the chain at the exact
   entry, and each on-chain memo anchors one audit hash.

A self-contained dashboard renders one live cycle: score cards with
per-component breakdowns, risk flags, decisions with reasons, devnet
actions with explorer links, and the audit trail with chain status. It
labels its data source honestly (DEMO DATA vs LIVE, simulated vs real
memos). The whole pipeline also runs offline on mock fixtures with one
command, so judges can replay it without a key.

**Stack:** Node 24 + TypeScript, zero runtime dependencies in the core,
33 unit tests. **Safety:** devnet only, paper positions, API key env-only.

Powered by CoinGecko API.

## Links (fill at submit time)
- GitHub repo: https://github.com/oxizbinance-aox/long-tail-agent *(to create)*
- Demo video (≤3 min): *(upload, then paste URL)*
- Dashboard snapshot: `dashboard.html` in the repo (live cycle, timestamped)

## Judge quick-start
```bash
npm test          # 33 tests
npm run demo      # offline end-to-end, 3 cycles, audit chain verified
npm run dashboard # dashboard.html (mock without key, live with key)
```

## Honest status notes (do not paste blindly — update before submitting)
- Live CoinGecko cycle verified 2026-12-13: 20 tokens scored/decided,
  1 PAPER_BUY, 4 WATCH, audit chain valid.
- Real devnet memo sender is built and unit-tested (signature verified
  in tests). On-chain anchor tx: *(paste explorer link once the devnet
  wallet is funded and a memo is sent; until then actions in the
  dashboard snapshot are labelled simulated)*.
- Devnet wallet: `8tKadMUpaGfZvXC2nf1s3s3uTxWaZ6B8HzsX2S4BjWYD`
  (fund via https://faucet.solana.com — RPC faucet is closed).
