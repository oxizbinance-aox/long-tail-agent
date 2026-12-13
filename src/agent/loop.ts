import { AuditLog } from "../audit/auditLog.ts";
import type { CoinGeckoClient, TokenSnapshot } from "../coingecko/types.ts";
import { scoreToken } from "../scoring/score.ts";
import type { ActionExecutor, ActionRecord } from "../solana/actions.ts";
import { decide, type Decision } from "./decisions.ts";

/**
 * The agent loop — one cycle:
 *   1. POLL     fetch long-tail Solana token snapshots from CoinGecko
 *   2. SCORE    score every token in code (transparent model)
 *   3. DECIDE   threshold rules -> PAPER_BUY / PAPER_EXIT / WATCH / IGNORE
 *   4. ACT      buys/exits become devnet memo actions (real signed tx
 *               when SOLANA_SEND_MEMOS=true, simulated otherwise)
 *   5. AUDIT    every step is appended to the hash-chained audit log
 *
 * The long-running scheduler calls runCycle() on POLL_INTERVAL_MS; the
 * scaffold demo calls it directly. Paper positions are tracked in-memory
 * (a Set of held mint addresses) — persistence lands with the UI build.
 */
export interface CycleSummary {
  polled: number;
  tokens: TokenSnapshot[];
  decisions: Decision[];
  actions: ActionRecord[];
  /** Action sends that failed (e.g. unfunded devnet wallet) — never hidden. */
  actionErrors: string[];
}

export class Agent {
  readonly held = new Set<string>();
  readonly audit: AuditLog;
  private readonly client: CoinGeckoClient;
  private readonly executor: ActionExecutor;
  private readonly watchlistSize: number;

  constructor(
    client: CoinGeckoClient,
    executor: ActionExecutor,
    audit: AuditLog,
    watchlistSize = 25,
  ) {
    this.client = client;
    this.executor = executor;
    this.audit = audit;
    this.watchlistSize = watchlistSize;
  }

  async runCycle(): Promise<CycleSummary> {
    const tokens = await this.client.listLongTailTokens(this.watchlistSize);
    this.audit.append("poll", {
      source: "coingecko",
      count: tokens.length,
      symbols: tokens.map((t) => t.symbol),
    });

    const decisions: Decision[] = [];
    const actions: ActionRecord[] = [];
    const actionErrors: string[] = [];

    for (const token of tokens) {
      const score = scoreToken(token);
      this.audit.append("score", {
        address: token.address,
        symbol: token.symbol,
        total: score.total,
        components: score.components,
        riskFlags: score.riskFlags,
      });

      const decision = decide(score, this.held.has(token.address));
      const decisionEntry = this.audit.append("decision", {
        address: decision.address,
        symbol: decision.symbol,
        kind: decision.kind,
        score: decision.score,
        reasons: decision.reasons,
      });
      decisions.push(decision);

      try {
        const action = await this.executor.execute(decision, decisionEntry.hash);
        if (action) {
          if (action.kind === "PAPER_BUY") this.held.add(action.address);
          if (action.kind === "PAPER_EXIT") this.held.delete(action.address);
          this.audit.append("action", { ...action });
          actions.push(action);
        }
      } catch (err) {
        // A failed on-chain send must not kill the cycle or fake a position:
        // record it in the audit trail and surface it in the summary.
        const message = err instanceof Error ? err.message : String(err);
        actionErrors.push(`${decision.kind} ${decision.symbol}: ${message}`);
        this.audit.append("action", {
          kind: decision.kind,
          symbol: decision.symbol,
          failed: true,
          error: message,
        });
      }
    }

    return { polled: tokens.length, tokens, decisions, actions, actionErrors };
  }
}
