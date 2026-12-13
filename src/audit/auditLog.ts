import { createHash } from "node:crypto";

/**
 * Audit trail — append-only JSONL log with a SHA-256 hash chain.
 *
 * Every poll, score, decision, and action is one line:
 *   { seq, ts, kind, payload, prevHash, hash }
 * where hash = sha256(prevHash + canonical JSON of {seq, ts, kind, payload}).
 * Any later edit to history breaks the chain at that entry, which
 * verifyChain() detects — that is what "full audit trail" means here:
 * not just a log, but a tamper-evident one. The same records are what the
 * devnet memo transactions anchor on-chain in the full build.
 */
export type AuditKind = "poll" | "score" | "decision" | "action";

export interface AuditEntry {
  seq: number;
  ts: string;
  kind: AuditKind;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

const GENESIS = "GENESIS";

function hashOf(seq: number, ts: string, kind: AuditKind, payload: unknown, prevHash: string): string {
  const canonical = JSON.stringify({ seq, ts, kind, payload });
  return createHash("sha256").update(prevHash + canonical).digest("hex");
}

export class AuditLog {
  private seq = 0;
  private prevHash = GENESIS;
  readonly entries: AuditEntry[] = [];

  append(kind: AuditKind, payload: Record<string, unknown>, ts = new Date().toISOString()): AuditEntry {
    this.seq += 1;
    const hash = hashOf(this.seq, ts, kind, payload, this.prevHash);
    const entry: AuditEntry = { seq: this.seq, ts, kind, payload, prevHash: this.prevHash, hash };
    this.entries.push(entry);
    this.prevHash = hash;
    return entry;
  }

  /** Serialize to JSONL (one entry per line) for storage or the UI. */
  toJsonl(): string {
    return this.entries.map((e) => JSON.stringify(e)).join("\n") + (this.entries.length ? "\n" : "");
  }
}

/** Verify a parsed chain. Returns the seq where it breaks, if it does. */
export function verifyChain(entries: AuditEntry[]): { ok: boolean; brokenAtSeq?: number } {
  let prev = GENESIS;
  for (const e of entries) {
    if (e.prevHash !== prev) return { ok: false, brokenAtSeq: e.seq };
    if (hashOf(e.seq, e.ts, e.kind, e.payload, e.prevHash) !== e.hash)
      return { ok: false, brokenAtSeq: e.seq };
    prev = e.hash;
  }
  return { ok: true };
}

/** Parse JSONL text back into entries (blank lines ignored). */
export function parseJsonl(text: string): AuditEntry[] {
  return text
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as AuditEntry);
}
