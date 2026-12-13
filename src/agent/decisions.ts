import type { TokenScore } from "../scoring/score.ts";

/**
 * Decision engine — pure threshold rules over the code-computed score.
 * Every decision carries its reasons, so the audit trail can explain
 * exactly why the agent acted (or didn't).
 */
export type DecisionKind = "PAPER_BUY" | "PAPER_EXIT" | "WATCH" | "IGNORE";

export interface Decision {
  address: string;
  symbol: string;
  kind: DecisionKind;
  score: number;
  reasons: string[];
}

export const BUY_THRESHOLD = 72;
export const WATCH_THRESHOLD = 55;
export const EXIT_THRESHOLD = 40;

export function decide(score: TokenScore, held: boolean): Decision {
  const reasons: string[] = [`score=${score.total}`];

  if (score.hardFlags.length > 0) {
    reasons.push(`vetoed by hard risk flag(s): ${score.hardFlags.join(", ")}`);
    return { address: score.address, symbol: score.symbol, kind: "IGNORE", score: score.total, reasons };
  }
  if (held && score.total < EXIT_THRESHOLD) {
    reasons.push(`held position fell below exit threshold ${EXIT_THRESHOLD}`);
    return { address: score.address, symbol: score.symbol, kind: "PAPER_EXIT", score: score.total, reasons };
  }
  if (score.total >= BUY_THRESHOLD) {
    reasons.push(`score >= buy threshold ${BUY_THRESHOLD}`);
    return { address: score.address, symbol: score.symbol, kind: "PAPER_BUY", score: score.total, reasons };
  }
  if (score.total >= WATCH_THRESHOLD) {
    reasons.push(`score >= watch threshold ${WATCH_THRESHOLD}`);
    return { address: score.address, symbol: score.symbol, kind: "WATCH", score: score.total, reasons };
  }
  reasons.push("below watch threshold");
  return { address: score.address, symbol: score.symbol, kind: "IGNORE", score: score.total, reasons };
}
