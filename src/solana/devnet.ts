import { createPrivateKey, generateKeyPairSync, sign as edSign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { Decision } from "../agent/decisions.ts";
import { buildMemo, PAPER_POSITION_USD, type ActionRecord } from "./actions.ts";

/**
 * Real Solana devnet memo sender — zero dependencies.
 *
 * Builds and signs a legacy Solana transaction carrying one Memo-program
 * instruction, using only Node's built-in Ed25519. DEVNET ONLY: the RPC
 * URL is validated against a devnet allowlist so this code can never be
 * pointed at mainnet by configuration. The keypair holds valueless
 * faucet SOL; the secret key lives in a gitignored local file (mode 600)
 * and is never logged.
 */
export const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const DEVNET_RPC_HOSTS = new Set(["api.devnet.solana.com"]);

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Encode(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  return "1".repeat(zeros) + out;
}

export function base58Decode(text: string): Uint8Array {
  let n = 0n;
  for (const ch of text) {
    const v = B58.indexOf(ch);
    if (v < 0) throw new Error(`invalid base58 character: ${ch}`);
    n = n * 58n + BigInt(v);
  }
  let zeros = 0;
  while (zeros < text.length && text[zeros] === "1") zeros += 1;
  const body: number[] = [];
  while (n > 0n) {
    body.unshift(Number(n % 256n));
    n /= 256n;
  }
  return new Uint8Array([...new Array(zeros).fill(0), ...body]);
}

/** Solana compact-u16 length prefix. */
export function compactU16(value: number): Uint8Array {
  const out: number[] = [];
  let v = value;
  for (;;) {
    const byte = v & 0x7f;
    v >>= 7;
    if (v === 0) {
      out.push(byte);
      return new Uint8Array(out);
    }
    out.push(byte | 0x80);
  }
}

export interface DevnetKeypair {
  address: string;
  /** 64 bytes: 32-byte Ed25519 seed + 32-byte public key (Solana format). */
  secretKey: Uint8Array;
}

export function generateDevnetKeypair(): DevnetKeypair {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pub = new Uint8Array(publicKey.export({ type: "spki", format: "der" }).subarray(-32));
  const seed = new Uint8Array(privateKey.export({ type: "pkcs8", format: "der" }).subarray(-32));
  const secretKey = new Uint8Array(64);
  secretKey.set(seed, 0);
  secretKey.set(pub, 32);
  return { address: base58Encode(pub), secretKey };
}

/** Load the keypair file, creating it (mode 600) on first use. */
export function loadOrCreateKeypair(path: string): { keypair: DevnetKeypair; created: boolean } {
  if (existsSync(path)) {
    const raw = JSON.parse(readFileSync(path, "utf8")) as {
      address: string;
      secretKey: number[];
    };
    const secretKey = new Uint8Array(raw.secretKey);
    if (secretKey.length !== 64) throw new Error(`keypair file ${path} is malformed`);
    const address = base58Encode(secretKey.subarray(32));
    if (address !== raw.address) throw new Error(`keypair file ${path} address mismatch`);
    return { keypair: { address, secretKey }, created: false };
  }
  const keypair = generateDevnetKeypair();
  writeFileSync(
    path,
    JSON.stringify({ address: keypair.address, secretKey: Array.from(keypair.secretKey) }),
    { mode: 0o600 },
  );
  return { keypair, created: true };
}

function signMessage(keypair: DevnetKeypair, message: Uint8Array): Uint8Array {
  // PKCS#8 DER prefix for an Ed25519 private key wrapping a 32-byte seed.
  const prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  const der = Buffer.concat([prefix, Buffer.from(keypair.secretKey.subarray(0, 32))]);
  const key = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  return new Uint8Array(edSign(null, message, key));
}

/**
 * Serialize + sign a legacy transaction with a single memo instruction.
 * Accounts: [fee payer/signer, memo program (readonly)].
 */
export function buildSignedMemoTransaction(
  keypair: DevnetKeypair,
  memo: string,
  recentBlockhash: string,
): { raw: Uint8Array; signature: string } {
  const payer = keypair.secretKey.subarray(32);
  const memoProgram = base58Decode(MEMO_PROGRAM_ID);
  const blockhash = base58Decode(recentBlockhash);
  if (blockhash.length !== 32) throw new Error("recentBlockhash must decode to 32 bytes");
  const memoBytes = new TextEncoder().encode(memo);
  const message = Buffer.concat([
    Buffer.from([1, 0, 1]), // header: 1 signer, 0 readonly signed, 1 readonly unsigned
    Buffer.from(compactU16(2)),
    Buffer.from(payer),
    Buffer.from(memoProgram),
    Buffer.from(blockhash),
    Buffer.from(compactU16(1)), // one instruction
    Buffer.from([1]), // programIdIndex = memo program
    Buffer.from(compactU16(1)),
    Buffer.from([0]), // memo signer account = fee payer
    Buffer.from(compactU16(memoBytes.length)),
    Buffer.from(memoBytes),
  ]);
  const signature = signMessage(keypair, message);
  const raw = Buffer.concat([Buffer.from(compactU16(1)), Buffer.from(signature), message]);
  return { raw: new Uint8Array(raw), signature: base58Encode(signature) };
}

export class DevnetRpc {
  private readonly url: string;

  constructor(url = "https://api.devnet.solana.com") {
    const host = new URL(url).hostname;
    if (!DEVNET_RPC_HOSTS.has(host)) {
      throw new Error(`Refusing non-devnet RPC host "${host}". This project is devnet-only.`);
    }
    this.url = url;
  }

  async call<T>(method: string, params: unknown[] = []): Promise<T> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
    if (body.error) throw new Error(`devnet RPC ${method} failed (${body.error.code}): ${body.error.message}`);
    return body.result as T;
  }

  async getBalanceLamports(address: string): Promise<number> {
    const r = await this.call<{ value: number }>("getBalance", [address]);
    return r.value;
  }

  /**
   * Request faucet SOL. NOTE: since Dec 2026 the public devnet RPC faucet
   * is closed (HTTP 410 "The RPC faucet is closed on this cluster") —
   * fund the wallet via https://faucet.solana.com instead. This method
   * surfaces that error verbatim rather than hiding it.
   */
  async requestAirdrop(address: string, lamports = 1_000_000_000): Promise<string> {
    return this.call<string>("requestAirdrop", [address, lamports]);
  }

  async sendMemo(keypair: DevnetKeypair, memo: string): Promise<string> {
    const { value } = await this.call<{ value: { blockhash: string } }>("getLatestBlockhash", [
      { commitment: "confirmed" },
    ]);
    const { raw, signature } = buildSignedMemoTransaction(keypair, memo, value.blockhash);
    const sent = await this.call<string>("sendTransaction", [
      Buffer.from(raw).toString("base64"),
      { encoding: "base64", preflightCommitment: "confirmed" },
    ]);
    if (sent !== signature) throw new Error("RPC returned a different signature than computed");
    // Poll until confirmed (or fail loudly after ~60s).
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const status = await this.call<{
        value: Array<{ confirmationStatus?: string; err: unknown } | null>;
      }>("getSignatureStatuses", [[signature], { searchTransactionHistory: true }]);
      const entry = status.value[0];
      if (entry?.err) throw new Error(`memo tx failed on-chain: ${JSON.stringify(entry.err)}`);
      if (entry?.confirmationStatus === "confirmed" || entry?.confirmationStatus === "finalized") {
        return signature;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error(`memo tx ${signature} not confirmed within 60s (may still land)`);
  }
}

/** Real executor: PAPER_BUY / PAPER_EXIT -> signed devnet memo tx. */
export class RealDevnetExecutor {
  private readonly rpc: DevnetRpc;
  private readonly keypair: DevnetKeypair;

  constructor(rpc: DevnetRpc, keypair: DevnetKeypair) {
    this.rpc = rpc;
    this.keypair = keypair;
  }

  get walletAddress(): string {
    return this.keypair.address;
  }

  async execute(decision: Decision, auditHash: string): Promise<ActionRecord | null> {
    if (decision.kind !== "PAPER_BUY" && decision.kind !== "PAPER_EXIT") return null;
    const memo = buildMemo(decision, auditHash);
    const signature = await this.rpc.sendMemo(this.keypair, memo);
    return {
      kind: decision.kind,
      address: decision.address,
      symbol: decision.symbol,
      notionalUsd: PAPER_POSITION_USD,
      memo,
      cluster: "devnet",
      simulated: false,
      signature,
      explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
    };
  }
}
