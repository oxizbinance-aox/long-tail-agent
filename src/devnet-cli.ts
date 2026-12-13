/**
 * Devnet wallet CLI — setup, balance, faucet attempt, memo anchor test.
 *
 *   node src/devnet-cli.ts setup          # create keypair if needed, show address + balance
 *   node src/devnet-cli.ts balance
 *   node src/devnet-cli.ts airdrop        # try RPC faucet (closed since Dec 2026; error shown)
 *   node src/devnet-cli.ts memo "text"    # send one real devnet memo tx, print explorer link
 *
 * The wallet holds valueless devnet SOL only. Fund it at
 * https://faucet.solana.com (devnet, paste the address) — the public RPC
 * faucet no longer serves airdrops.
 */
import { loadConfig } from "./config.ts";
import { DevnetRpc, loadOrCreateKeypair } from "./solana/devnet.ts";

const config = loadConfig();
const rpc = new DevnetRpc(config.solanaRpcUrl);
const { keypair, created } = loadOrCreateKeypair(config.solanaKeypairPath);
const command = process.argv[2] ?? "setup";

async function showBalance(): Promise<number> {
  const lamports = await rpc.getBalanceLamports(keypair.address);
  console.log(`wallet:  ${keypair.address}${created ? " (newly created)" : ""}`);
  console.log(`balance: ${lamports / 1e9} devnet SOL (${lamports} lamports)`);
  if (lamports === 0) {
    console.log("fund it: https://faucet.solana.com -> devnet -> paste the address above");
  }
  return lamports;
}

if (command === "setup" || command === "balance") {
  await showBalance();
} else if (command === "airdrop") {
  try {
    const sig = await rpc.requestAirdrop(keypair.address);
    console.log(`airdrop requested: ${sig}`);
  } catch (err) {
    console.error(`airdrop failed: ${err instanceof Error ? err.message : String(err)}`);
    console.error("use the web faucet instead: https://faucet.solana.com (devnet)");
    process.exitCode = 1;
  }
  await showBalance();
} else if (command === "memo") {
  const text =
    process.argv[3] ??
    JSON.stringify({ app: "long-tail-agent", v: 1, action: "ANCHOR_TEST", ts: new Date().toISOString() });
  const lamports = await showBalance();
  if (lamports === 0) {
    console.error("wallet is unfunded — memo tx would fail. Fund it first (see above).");
    process.exitCode = 1;
  } else {
    const signature = await rpc.sendMemo(keypair, text);
    console.log(`memo confirmed: ${signature}`);
    console.log(`explorer: https://explorer.solana.com/tx/${signature}?cluster=devnet`);
  }
} else {
  console.error(`unknown command "${command}" — use setup | balance | airdrop | memo`);
  process.exitCode = 1;
}
