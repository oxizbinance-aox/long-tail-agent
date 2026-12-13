# DESIGN — Long-Tail Agent

**Hackathon:** Long Tail: a CoinGecko API Hackathon on Solana (Superteam Earn)
**Track:** AI Agents
**Build window:** Dec 1–15, 2026 · **Submissions close:** Dec 15, 2026, 23:59 UTC · **Results:** Dec 22, 2026
**Concept (as submitted on the API access form):** *An autonomous agent that monitors long-tail Solana tokens with the CoinGecko API, scores them, and acts on-chain with a full audit trail.*

---

## 1. What it is

Thousands of Solana tokens sit in the "long tail": real liquidity and real volume, but too small for mainstream dashboards to cover and too numerous for a human to watch. Long-Tail Agent is an autonomous agent that:

1. **Polls** CoinGecko for long-tail Solana tokens on an interval,
2. **Scores** every token with a transparent model computed in code,
3. **Decides** with explicit threshold rules (buy / exit / watch / ignore),
4. **Acts** on Solana **devnet** by anchoring each action as a signed memo transaction, and
5. **Audits** everything in a hash-chained, tamper-evident trail that a dashboard renders live.

It is a working agent loop, not a chatbot wrapper: the intelligence is a deterministic, unit-tested scoring and decision pipeline fed by CoinGecko data, and its on-chain footprint is independently verifiable on devnet.

## 2. Agent loop

```
            ┌──────────────────── every POLL_INTERVAL_MS ───────────────────┐
            │                                                               │
            ▼                                                               │
  [1] POLL ─ CoinGecko client (real API, or mock adapter pre-key)           │
            GET /onchain/networks/solana/trending_pools                     │
            + token info (price, mcap, FDV, holders)                        │
            → normalized TokenSnapshot[]                                    │
            ▼                                                               │
  [2] SCORE ─ scoreToken(): 6 weighted components, 0–100                    │
            liquidity .22 · volumeMomentum .20 · priceMomentum .16          │
            maturity .16 · buyPressure .14 · holders .12                    │
            + risk flags (LOW_LIQUIDITY, BLOW_OFF_TOP = hard vetoes)        │
            ▼                                                               │
  [3] DECIDE ─ decide(): score ≥72 → PAPER_BUY · ≥55 → WATCH                │
            held & <40 → PAPER_EXIT · hard flag → IGNORE                    │
            every decision carries human-readable reasons                   │
            ▼                                                               │
  [4] ACT ─── PAPER_BUY / PAPER_EXIT → Solana devnet memo transaction       │
            memo = {app, action, token, score, auditHash}                   │
            ▼                                                               │
  [5] AUDIT ─ append poll/score/decision/action to the hash-chained         │
            JSONL audit log (SHA-256 linked, tamper-evident) ───────────────┘
```

Implementation status (Dec 4): steps 1–5 are **built and tested** against the
mock adapter (`src/agent/loop.ts`, `npm run demo`). The real API client and
the real devnet sender slot in behind the same interfaces.

### Scoring model (computed in code — no ML, no LLM)

| Component | Weight | Signal | Shape |
|---|---|---|---|
| Liquidity | 0.22 | Pool reserves (USD) | log scale, $5k → 0, $2M → 1 |
| Volume momentum | 0.20 | 24h volume change % + volume/liquidity ratio | healthy turnover peaks at ratio ≈ 0.5 |
| Price momentum | 0.16 | 24h price change % | linear −20%→0, +40%→1, decays on blow-off tops (>+120%) |
| Maturity | 0.16 | Pool age + circulating share (mcap/FDV) | log age to ~1 yr; higher circulating share scores higher |
| Buy pressure | 0.14 | buys / (buys + sells), 24h on-chain txns | 0.5 neutral when no txns |
| Holders | 0.12 | Holder count | log scale, 100 → 0, 50k → 1; **neutral 0.5 when the API doesn't expose it — never invented** |

Risk flags: `LOW_LIQUIDITY` (< $10k) and `BLOW_OFF_TOP` (> +180%/24h) are
**hard vetoes** — no buy at any score. `SELL_PRESSURE`, `THIN_VOLUME`, and
`VERY_NEW` are soft flags shown in the UI and audit trail. Thresholds:
buy ≥ 72, watch ≥ 55, exit a held position < 40. Every constant lives in
`src/scoring/score.ts` / `src/agent/decisions.ts` and is unit-tested.

## 3. What "acts on-chain" means — safely

- **Devnet only.** The agent's wallet holds devnet SOL (free, valueless,
  faucet-issued). `src/config.ts` *refuses to run* if `SOLANA_CLUSTER` is
  not `devnet`. No real funds exist anywhere in this system, ever.
- **Actions are memo transactions.** A PAPER_BUY/PAPER_EXIT sends a Solana
  devnet transaction whose memo embeds the action, the token, the score,
  and the hash of the audit entry that justified it. Positions are paper
  positions (fixed $250 notional bookkeeping) — the chain stores *proof of
  the agent's decisions*, not trades.
- **Why this is the right design for a hackathon:** it demonstrates the full
  autonomous loop — perceive → decide → act → prove — with an audit trail
  anyone can verify against a public explorer, at zero financial risk to
  anyone. The same pipeline could later be pointed at real execution by
  swapping one module; the design document says so openly rather than
  pretending paper actions are real trades.

In this scaffold the executor is simulated (deterministic pseudo-signatures,
`simulated: true` in every record). The Dec 8 step replaces it with a real
`@solana/web3.js` devnet memo sender; the memo payload format is frozen
now so nothing downstream changes.

## 4. Audit trail format

Append-only JSONL. One line per event (`poll` | `score` | `decision` | `action`):

```json
{"seq": 17, "ts": "2026-12-04T05:00:00.000Z", "kind": "decision",
 "payload": {"symbol": "AFROG", "kind": "PAPER_BUY", "score": 74, "reasons": ["score=74", "score >= buy threshold 72"]},
 "prevHash": "9f2c…", "hash": "b71a…"}
```

`hash = sha256(prevHash + canonical{seq, ts, kind, payload})`. Editing any
historical entry breaks every subsequent link; `verifyChain()` (unit-tested,
including a tamper case) finds the exact entry where history was rewritten.
The dashboard shows the chain status live, and each on-chain memo anchors
one audit hash — two independent layers of verifiability.

## 5. Stack choice

**Node 24 + TypeScript, zero runtime dependencies in the core.**

- One language across agent, API client, and the static-site dashboard —
  the demo site and the agent share the scoring/audit modules verbatim.
- Node 24 runs TypeScript natively and ships a test runner, so the
  scaffold builds and tests with **no install step** — the whole demo
  works the minute the repo is cloned, which matters for judges.
- `@solana/web3.js` is the standard Solana client for the Dec 8 devnet
  step; CoinGecko is plain HTTPS + `fetch`. Python was the alternative
  (faster to prototype the scoring), but it would have split the stack
  (Python agent + JS UI + JS Solana) for no judging benefit.

Layout: `src/coingecko` (client + mock + fixtures) · `src/scoring` ·
`src/agent` (loop + decisions) · `src/solana` (actions) · `src/audit` ·
`test/` (node:test) · `src/demo.ts` (offline end-to-end demo).

## 6. Judging criteria mapping

| Criterion | How the design answers it |
|---|---|
| **Best use of CoinGecko API** | CoinGecko is the agent's *only* data source and its core: onchain trending pools for discovery, token/pool data for all six scoring signals, holder counts where exposed. No CoinGecko data → no scores, no decisions, no actions. Rate-limit-aware polling interval; normalized snapshot layer documented field-by-field. |
| **Real-world usefulness** | The long tail is where retail users actually get hurt (thin liquidity, blow-off tops, wash volume). A transparent, explainable watcher with hard risk vetoes is a genuinely useful primitive — as a dashboard, an alerting agent, or a safety layer in front of any Solana consumer app. |
| **Design & experience** | Live dashboard: token table with per-component score bars (not just a number), risk flags as first-class UI, decision feed with reasons, audit-trail viewer with chain-valid indicator, devnet explorer links for every action. Judges can replay the offline mock demo with one command. |
| **Onchain & technical execution** | Real signed devnet memo transactions anchoring audit hashes; hash-chained tamper-evident log; deterministic scoring with 27 unit tests; config hard-refuses mainnet; key handled env-only and never committed. |

## 7. Build plan — Dec 4–15

| Day | Work | Exit criteria |
|---|---|---|
| **Dec 4** (today) | Design doc; scaffold: config, CoinGecko client + mock fixtures, scoring model, decisions, audit chain, simulated executor, agent loop, tests, README skeleton | ✅ `npm test` green (27), `npm run demo` runs 3 cycles offline |
| Dec 5 | **API key lands (email)** → verify Analyst endpoints against `mapPoolToSnapshot`, fix field mapping, first live poll; tune poll interval to plan rate limits | Live snapshots score identically in shape to fixtures |
| Dec 6 | Scoring v1.1: calibrate thresholds against a day of real long-tail data; add watchlist persistence | Threshold notes written into DESIGN/README |
| Dec 7 | Decision engine hardening: position sizing by score band, cooldown per token, exit rules; audit log to disk (JSONL file) | Multi-cycle live run with sane action cadence |
| Dec 8 | **Real devnet actions**: agent keypair (devnet faucet SOL), `@solana/web3.js` memo sender replaces simulator; explorer links in audit records | Real devnet tx signatures verifiable on explorer |
| Dec 9 | Audit service: log reader API + chain verification endpoint for the UI | UI can fetch + verify the full trail |
| Dec 10 | **Dashboard UI** (static site): scores table, component bars, decision feed, audit viewer, action links | Demo site runs locally end-to-end on live data |
| Dec 11 | Polish: empty/error states, rate-limit backoff, mobile layout, "Powered by CoinGecko API" attribution, README final pass | Fresh-clone setup works from README alone |
| Dec 12 | Full dry run as a judge would: clone → setup → mock demo → live run; fix friction | Dry-run checklist signed off |
| Dec 13 | **Demo video** (≤ 3 min): problem → live agent cycle → a buy anchored on devnet → audit verification | Video recorded and reviewed |
| Dec 14 | **Public GitHub repo** (needs user's go) + push, final README/.env.example check (no keys!), Superteam submission drafted | Repo public; submission form filled |
| Dec 15 | Submit on Superteam before 23:59 UTC; buffer for surprises | **Submitted** — confirmation captured |

### Critical path

**API key arrival → endpoint verification (Dec 5) → live scoring (Dec 6–7) →
real devnet sender (Dec 8) → dashboard (Dec 10) → video (Dec 13) → repo +
submission (Dec 14–15).**

Mitigations already in place: the mock adapter makes every step except live
endpoint verification buildable *today*; the memo payload and audit format
are frozen so the devnet swap is one module; the video/submission block has
a two-day buffer. Biggest external risks: key email delay (mitigated —
mock), Analyst-plan endpoint differences (contained in one mapping
function), devnet faucet rate limits (request SOL early on Dec 8).

## 8. Rules compliance

- Work is new, built from Dec 4 (inside the Dec 1–15 window); scaffold
  created for this hackathon only.
- One project, AI Agents track only.
- CoinGecko API is the product's core data source; product acts on Solana
  (devnet memos).
- API key lives only in `.env` (gitignored); `.env.example` ships
  placeholders only; nothing secret is ever committed.
- "Powered by CoinGecko API" attribution in README and dashboard footer.
