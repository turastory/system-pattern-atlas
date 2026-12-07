/*
 * Fail fast at startup: read every setting once, check it against what the code below relies on,
 * and refuse to start with a message that names each bad variable. `URL.canParse` rejects a value
 * without a scheme, so "hooks.example.com/refund" fails here instead of on the first refund.
 */

export interface ShopConfig {
  readonly refundWebhookUrl: URL;
  /** A fraction: 0.15 means 15% off. */
  readonly discountRate: number;
}

export type Env = Readonly<Record<string, string | undefined>>;

/** All the problems found in the environment, one line per variable. */
export class ConfigError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`invalid configuration:\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
    this.name = "ConfigError";
    this.problems = problems;
  }
}

function webhookUrl(raw: string | undefined, problems: string[]): URL | undefined {
  if (!raw) {
    problems.push("REFUND_WEBHOOK_URL is required");
    return undefined;
  }
  if (!URL.canParse(raw)) {
    problems.push(`REFUND_WEBHOOK_URL=${JSON.stringify(raw)}: not an absolute URL`);
    return undefined;
  }
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    problems.push(`REFUND_WEBHOOK_URL=${JSON.stringify(raw)}: want http or https`);
    return undefined;
  }
  return url;
}

function fraction(raw: string | undefined, problems: string[]): number | undefined {
  const rate = Number(raw);
  if (raw === undefined || raw.trim() === "" || !Number.isFinite(rate) || rate < 0 || rate >= 1) {
    problems.push(
      `DISCOUNT_RATE=${JSON.stringify(raw ?? "")}: want a fraction in [0, 1), such as 0.15 for 15%`,
    );
    return undefined;
  }
  return rate;
}

/** Reads the shop settings or throws one ConfigError listing every bad variable. */
export function loadConfig(env: Env): ShopConfig {
  const problems: string[] = [];
  const refundWebhookUrl = webhookUrl(env.REFUND_WEBHOOK_URL, problems);
  const discountRate = fraction(env.DISCOUNT_RATE, problems);
  if (!refundWebhookUrl || discountRate === undefined) throw new ConfigError(problems);
  return { refundWebhookUrl, discountRate };
}

/**
 * The entry point's start-up. It returns the exit code instead of calling process.exit, so
 * pending writes to stderr still go out. In main: `process.exitCode = boot(process.env, serve,
 * console.error)`.
 */
export function boot(
  env: Env,
  serve: (config: ShopConfig) => void,
  report: (message: string) => void,
): number {
  let config: ShopConfig;
  try {
    config = loadConfig(env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    report(error.message);
    return 1;
  }
  serve(config);
  return 0;
}
