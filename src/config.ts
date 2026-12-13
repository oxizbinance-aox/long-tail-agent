/**
 * Runtime configuration.
 *
 * The CoinGecko API key is read ONLY from the COINGECKO_API_KEY environment
 * variable. It is never hardcoded, never logged, and never written to disk
 * by this codebase.
 */
export interface AgentConfig {
  coingeckoApiKey: string | null;
  coingeckoBaseUrl: string;
  /** True when there is no key, or when USE_MOCK_DATA=true forces it. */
  useMockData: boolean;
  pollIntervalMs: number;
  solanaCluster: "devnet";
  solanaRpcUrl: string;
  /** True only when SOLANA_SEND_MEMOS=true: send real devnet memo txs. */
  solanaSendMemos: boolean;
  /** Local gitignored devnet keypair file (valueless faucet SOL only). */
  solanaKeypairPath: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const key = env.COINGECKO_API_KEY?.trim() ? env.COINGECKO_API_KEY.trim() : null;
  const forceMock = (env.USE_MOCK_DATA ?? "").toLowerCase() === "true";

  const cluster = (env.SOLANA_CLUSTER ?? "devnet").toLowerCase();
  if (cluster !== "devnet") {
    // Hard guardrail: this project is devnet-only. Refuse to run otherwise.
    throw new Error(
      `SOLANA_CLUSTER must be "devnet" for this project (got "${env.SOLANA_CLUSTER}"). ` +
        `Real funds are never used.`,
    );
  }

  return {
    coingeckoApiKey: key,
    coingeckoBaseUrl:
      env.COINGECKO_BASE_URL?.trim() || "https://pro-api.coingecko.com/api/v3",
    useMockData: forceMock || key === null,
    pollIntervalMs: Number(env.POLL_INTERVAL_MS ?? 300_000) || 300_000,
    solanaCluster: "devnet",
    solanaRpcUrl: env.SOLANA_RPC_URL?.trim() || "https://api.devnet.solana.com",
    solanaSendMemos: (env.SOLANA_SEND_MEMOS ?? "").toLowerCase() === "true",
    solanaKeypairPath: env.SOLANA_KEYPAIR_PATH?.trim() || "data/devnet-keypair.json",
  };
}
