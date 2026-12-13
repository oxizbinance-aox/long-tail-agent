import assert from "node:assert/strict";
import { createPublicKey, verify as edVerify } from "node:crypto";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  MEMO_PROGRAM_ID,
  DevnetRpc,
  base58Decode,
  base58Encode,
  buildSignedMemoTransaction,
  compactU16,
  generateDevnetKeypair,
  loadOrCreateKeypair,
} from "../src/solana/devnet.ts";

test("base58 round-trips and matches known vectors", () => {
  assert.equal(base58Encode(new Uint8Array(32)), "11111111111111111111111111111111");
  assert.equal(base58Decode(MEMO_PROGRAM_ID).length, 32);
  const bytes = new Uint8Array([0, 0, 1, 2, 250, 255, 42]);
  assert.deepEqual(base58Decode(base58Encode(bytes)), bytes);
  assert.throws(() => base58Decode("0OIl"), /invalid base58/);
});

test("compact-u16 encodes Solana length prefixes", () => {
  assert.deepEqual(compactU16(0), new Uint8Array([0]));
  assert.deepEqual(compactU16(127), new Uint8Array([127]));
  assert.deepEqual(compactU16(128), new Uint8Array([128, 1]));
  assert.deepEqual(compactU16(300), new Uint8Array([172, 2]));
});

test("signed memo transaction verifies against the keypair", () => {
  const keypair = generateDevnetKeypair();
  const blockhash = base58Encode(new Uint8Array(32).fill(7));
  const memo = JSON.stringify({ app: "long-tail-agent", action: "PAPER_BUY", score: 80 });
  const { raw, signature } = buildSignedMemoTransaction(keypair, memo, blockhash);

  // Layout: compact(1) + 64-byte signature + message.
  assert.equal(raw[0], 1);
  const sig = raw.subarray(1, 65);
  const message = raw.subarray(65);
  assert.equal(base58Encode(sig), signature);
  // Header + account count, then payer, then memo program.
  assert.deepEqual(Array.from(message.subarray(0, 4)), [1, 0, 1, 2]);
  assert.deepEqual(message.subarray(4, 36), keypair.secretKey.subarray(32));
  assert.deepEqual(message.subarray(36, 68), base58Decode(MEMO_PROGRAM_ID));
  assert.ok(Buffer.from(raw).includes(Buffer.from(memo)));

  const spki = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    Buffer.from(keypair.secretKey.subarray(32)),
  ]);
  const pub = createPublicKey({ key: spki, format: "der", type: "spki" });
  assert.ok(edVerify(null, message, pub, sig));
});

test("keypair file is created mode 600 and reloads identically", () => {
  const path = join(mkdtempSync(join(tmpdir(), "lt-")), "keypair.json");
  const first = loadOrCreateKeypair(path);
  assert.equal(first.created, true);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  const second = loadOrCreateKeypair(path);
  assert.equal(second.created, false);
  assert.equal(second.keypair.address, first.keypair.address);
});

test("RPC client refuses non-devnet hosts", () => {
  assert.throws(() => new DevnetRpc("https://api.mainnet-beta.solana.com"), /devnet-only/);
  assert.ok(new DevnetRpc("https://api.devnet.solana.com"));
});
