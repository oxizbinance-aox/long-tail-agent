# DEMO SCRIPT — Long-Tail Agent (≤ 3:00)

**Project:** Long Tail: a CoinGecko API Hackathon on Solana (Superteam Earn), AI Agents track
**Deadline:** Wed 2026-12-16 06:59 WIB (Dec 15, 23:59 UTC)
**Narration:** English voiceover, **348 words ≈ 2:19 of speech at ~150 wpm**;
with title card, pauses between sections, and end card the full cut lands
at **≈ 2:40–2:50**, safely under 3:00. Do not add ad-libbed lines without
cutting the same number of words elsewhere.

**Honest-label rule (read first):** as of 2026-12-13 the generated
`dashboard.html` is a **LIVE CoinGecko cycle** (20 tokens, 1 PAPER_BUY,
4 WATCH, audit chain valid) and its action is labelled
**“devnet (simulated)”** because the devnet wallet is not funded yet.
The rendered `demo.mp4` (2:23, 720p, burned-in captions) uses mock-fixture
examples (AFROG/MELN/DUST) for the scoring walkthrough. If, before
submitting, the devnet wallet is funded and a real memo transaction is
sent, use the two marked **SWAP** lines instead — and only then. Never say “live” over mock data, never say “on-chain” over a
simulated signature, and always keep the on-screen labels visible:
**paper positions · devnet only · simulated vs real memo**.

---

## Script

### 0:00–0:25 — 1. Problem (54 words)

**On screen / shot:** Title card “Long-Tail Agent — Powered by CoinGecko
API”, then cut to the top of `dashboard.html` (header + stat row). Slow
push-in. Lower-third: *Paper positions · Solana devnet only*.

> Thousands of Solana tokens have real liquidity and real volume, but they
> are too small for mainstream dashboards, and too numerous for any human
> to watch. That long tail is exactly where retail users get hurt: thin
> liquidity, blow-off tops, and wash volume. Long-Tail Agent watches it
> autonomously, and proves every decision it makes.

### 0:25–1:05 — 2. Agent cycle + dashboard (63 words)

**On screen / shot:** Terminal running `npm run demo` (3 cycles scrolling),
then the dashboard token grid. Highlight the stat row (8 tokens polled ·
1 paper buy · 3 watch · 1 held paper position) and the AFROG
“PAPER BUY 74/100” card. Keep the **DEMO DATA** pill in frame if recording
the mock build.

**SWAP (only if the dashboard header shows live CoinGecko data):** replace
“one agent cycle” with “one live agent cycle, on live CoinGecko data”.

> Here is one agent cycle. The agent polls CoinGecko's on-chain trending
> pools for Solana, normalizes each token, scores it, decides, and acts.
> On this dashboard you can see eight tokens polled, one paper buy, three
> on watch, and one held paper position. Every card shows the score, the
> decision, the risk flags, and the exact reasons behind it. Nothing is a
> black box.

### 1:05–1:40 — 3. Scoring transparency (74 words)

**On screen / shot:** Zoom into one card's six component bars (AFROG:
liquidity 22%, volumeMomentum 20%, priceMomentum 16%, maturity 16%,
buyPressure 14%, holders 12%), then pan to the vetoed cards — MELN
MoonMelon with the `BLOW_OFF_TOP` flag and DUST DustyTrail with
`LOW_LIQUIDITY` / `THIN_VOLUME`.

> The score is computed in code, not by an LLM. Six weighted components:
> liquidity, volume momentum, price momentum, maturity, buy pressure, and
> holders, each shown as its own bar. Seventy-two or above is a paper
> buy, fifty-five is watch, and a held position below forty exits. Two
> hard vetoes override any score: liquidity under ten thousand dollars,
> or a pump over one hundred eighty percent in twenty-four hours.
> MoonMelon is vetoed. DustyTrail is vetoed.

### 1:40–2:10 — 4. Devnet memo anchor (65 words)

**On screen / shot:** Dashboard “Devnet actions” table (PAPER_BUY AFROG,
$250 paper, cluster + signature columns). Hold on the
**“devnet (simulated)”** label while the simulated line is spoken. If a
real devnet transaction exists, open its Solana Explorer (devnet) page and
show the memo payload instead.

**SWAP (only if a real, funded devnet memo transaction was sent and is
visible on the explorer):** replace the two sentences “In this recording
that memo is simulated and labelled simulated on screen. With a funded
devnet wallet, the same payload is sent as a real devnet transaction.”
with: “Here is that memo on the Solana devnet explorer, signed by the
agent's devnet wallet.”

> When the agent buys or exits, the position is paper only, with a fixed
> two-hundred-fifty-dollar notional. The action is anchored as a Solana
> devnet memo containing the action, token, score, and audit hash. In this
> recording that memo is simulated and labelled simulated on screen. With
> a funded devnet wallet, the same payload is sent as a real devnet
> transaction. Never mainnet, never real funds.

### 2:10–2:35 — 5. Audit-chain verification (55 words)

**On screen / shot:** Dashboard “Audit trail (SHA-256 hash chain)” table
with the “18 audit entries · chain valid ✓” stat, then terminal tail of
`npm run demo` showing `Audit trail: 54 entries, chain valid = true`.
Optionally flash the `npm test` summary (see checklist note on the flaky
timestamp test) — only if that run is fully green.

> Every poll, score, decision, and action is appended to a SHA-256
> hash-chained audit log. Each entry links to the previous hash, so
> editing history breaks every link after it, and verification finds the
> exact entry that was rewritten. Here the dashboard shows the chain is
> valid, and the demo verifies fifty-four entries across three cycles.

### 2:35–2:55 — 6. Close (37 words)

**On screen / shot:** Back to the dashboard header / title card.
End card text: *Long-Tail Agent · Powered by CoinGecko API · Paper
positions · Solana devnet only* (+ repo URL once the public repo exists).
Hold 2 seconds after the last word, then cut.

> CoinGecko is the agent's only data source: no CoinGecko data, no
> scores, no decisions, no actions. Long-Tail Agent turns the riskiest
> corner of Solana into a transparent, explainable, verifiable system.
> Powered by the CoinGecko API. Thank you.

**Word-count check:** 54 + 63 + 74 + 65 + 55 + 37 = **348 words**.
348 ÷ 150 wpm = 2:19 speech; + ~5 s title, ~2 s pause × 5 section breaks,
2 s end hold ≈ **2:36 total**. Headroom to 3:00: ~24 s — use it for slower,
clearer delivery, not extra claims.

---

## Recording checklist

### Before recording

- [ ] Decide which truth you are recording and lock it:
      **(A) mock + simulated** (current state, primary script), or
      **(B) live CoinGecko data + real funded devnet memo** (SWAP lines).
      Do not mix: live data with a simulated memo still uses the simulated
      line in §4; a real memo over mock data still keeps the DEMO DATA
      label visible in §2.
- [ ] Never show `coingecko-key.txt`, `.env`, `data/devnet-keypair.json`,
      terminal scrollback containing keys, or wallet seed phrases. Record
      in a clean terminal/profile; close notifications.
- [ ] 1920×1080 (or 1280×720 minimum), browser zoom set so dashboard text
      is readable at 720p; dark dashboard on a dark background, no glare.
- [ ] Rehearse once with a timer. Target 2:40–2:55 final file; hard cap 3:00.

### Commands to run on camera (in this order)

```bash
cd ~/workspace/opportunities/long-tail-coingecko
npm test            # test suite — show the green summary only
npm run demo        # 3 offline cycles: scores, PAPER_BUY action, audit verify
npm run dashboard   # regenerates dashboard.html, then open it in the browser
```

- `npm test` — 28 tests. **Known flake (seen 2026-12-13):**
  `test/client.test.ts` can fail by a 1 ms `capturedAt` timestamp
  difference; a re-run passed 28/28. If it flakes on camera, re-run once
  off-camera and record the green run — do not narrate “all tests pass”
  over a red summary.
- `npm run demo` — offline, no key, no network. Expected tail:
  `Audit trail: 54 entries, chain valid = true` and
  `Held paper positions: 1`. The action line reads
  `ACTION PAPER_BUY AFROG (devnet, simulated)` — that “simulated” is the
  honest label; keep it in frame.
- `npm run dashboard` — **rewrites `dashboard.html`** (that is its job).
  With no `COINGECKO_API_KEY` in the environment it regenerates the
  DEMO DATA / simulated version; with the key set it generates the live
  version. Check the header pill after running it and match the narration
  variant to what it actually says before recording §2/§4.

### What to show (shot list)

1. Title card + dashboard header/stat row (§1).
2. `npm run demo` cycles + dashboard grid + AFROG PAPER BUY card (§2).
3. Six component bars on one card; MELN `BLOW_OFF_TOP` and DUST
   `LOW_LIQUIDITY` veto cards (§3).
4. “Devnet actions” table with the simulated label — or the real devnet
   explorer memo page, only if it truly exists (§4).
5. Audit-trail table + “chain valid ✓”, terminal
   `54 entries, chain valid = true` (§5).
6. End card with attribution + safety labels (§6).

### Honest labels — keep on screen / in narration

- **Paper positions** — fixed $250 notional bookkeeping; no real trades.
- **Devnet only** — config refuses any non-devnet cluster; no real funds.
- **Simulated vs real memo** — say which one is on screen, every time.
- **Mock vs live data** — the DEMO DATA pill stays visible in mock mode.
- **No LLM decides** — scoring/decision are deterministic code; say so (§3).
- **Attribution** — “Powered by CoinGecko API” in dashboard footer, §6,
  and the end card.

### After recording

- [ ] Verify final file: duration ≤ 3:00, voice intelligible, captions
      burned in or uploaded as subtitles, labels legible at 720p.
- [ ] Watch once at 1× with sound off (captions carry it) and once with
      eyes off (narration carries it).
- [ ] Upload unlisted/public per Superteam submission form; paste the link
      into the submission before Wed 2026-12-16 06:59 WIB. Keep this
      script + the raw recording with the project files.
