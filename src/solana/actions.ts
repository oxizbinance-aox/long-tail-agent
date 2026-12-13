import { createHash } from "node:crypto";
import type { Decision } from "../agent/decisions.ts";

/**
 * Solana action layer — DEVNET ONLY, SIMULATED in this scaffold.
 *
 * "Acting on-chain" for this hackathon means: every PAPER_BUY / PAPER_EXIT
 * decision produces a signed Solana **devnet** transaction carrying a memo
 * with the decision + audit-entry hash. That anchors the audit trail
 * on-chain (anyone can verify the agent's history against devnet) without
 * ever touching real funds: devnet SOL is free faucet money with no value.
 *
 * The simulated executor below builds the exact memo payload and a
 * deterministic pseudo-signature so the pipeline runs offline. The real
 * sender (src/solana/devnet.ts, zero-dependency signed memo tx) uses the
 * identical payload format and is enabled with SOLANA_SEND_MEMOS=true.
 */
export interface ActionRecord {
  kind: "PAPER_BUY" | "PAPER_EXIT";
  address: string;
  symbol: string;
  /** Notional paper position size in USD (simulation bookkeeping only). */
  notionalUsd: number;
  /** Memo payload exactly as it will be embedded in the devnet tx. */
  memo: string;
  cluster: "devnet";
  /** True until the real devnet sender lands; false would mean a real tx. */
  simulated: boolean;
  /** Pseudo-signature when simulated; real base58 tx signature otherwise. */
  signature: string;
  /** Devnet explorer link — present only for real transactions. */
  explorerUrl?: string;
}

/** Anything that can turn a decision into a (simulated or real) action. */
export interface ActionExecutor {
  execute(
    decision: Decision,
    auditHash: string,
  ): Promise<ActionRecord | null> | ActionRecord | null;
}

export const PAPER_POSITION_USD = 250;

export function buildMemo(decision: Decision, auditHash: string): string {
  return JSON.stringify({
    app: "long-tail-agent",
    v: 1,
    action: decision.kind,
    token: decision.address,
    symbol: decision.symbol,
    score: decision.score,
    audit: auditHash,
  });
}

export class DevnetActionExecutor {
  private counter = 0;

  execute(decision: Decision, auditHash: string): ActionRecord | null {
    if (decision.kind !== "PAPER_BUY" && decision.kind !== "PAPER_EXIT") return null;
    this.counter += 1;
    const memo = buildMemo(decision, auditHash);
    const signature = createHash("sha256")
      .update(`devnet-sim:${this.counter}:${memo}`)
      .digest("hex");
    return {
      kind: decision.kind,
      address: decision.address,
      symbol: decision.symbol,
      notionalUsd: PAPER_POSITION_USD,
      memo,
      cluster: "devnet",
      simulated: true,
      signature,
    };
  }
}
