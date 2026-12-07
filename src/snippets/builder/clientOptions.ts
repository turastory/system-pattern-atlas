/**
 * An HTTP client's settings as one options object, the usual TypeScript shape for a constructor
 * with many optional parameters. A missing key, or one set to `undefined`, means the default;
 * any other value wins, 0 included. The combination is checked once, before the client exists,
 * and the client is frozen, so no half-configured client is ever handed out.
 */

export interface ClientOptions {
  readonly baseUrl: string;
  readonly timeoutMs?: number;
  readonly retries?: number;
  readonly userAgent?: string;
  /** A client certificate needs its key: set both or neither. */
  readonly certFile?: string;
  readonly keyFile?: string;
}

export type Client = Readonly<Required<ClientOptions>>;

export const DEFAULTS = { timeoutMs: 10_000, retries: 3, userAgent: "shop/1.0" } as const;

export function createClient(options: ClientOptions): Client {
  // `??` per key rather than `{ ...DEFAULTS, ...options }`: a spread copies an explicit
  // `undefined` over the default.
  const client: Client = {
    baseUrl: options.baseUrl,
    timeoutMs: options.timeoutMs ?? DEFAULTS.timeoutMs,
    retries: options.retries ?? DEFAULTS.retries,
    userAgent: options.userAgent ?? DEFAULTS.userAgent,
    certFile: options.certFile ?? "",
    keyFile: options.keyFile ?? "",
  };
  if (client.baseUrl === "") throw new Error("base URL is required");
  if (client.timeoutMs <= 0) throw new Error("timeout must be positive");
  if (!Number.isInteger(client.retries) || client.retries < 0)
    throw new Error("retries must be a whole number, 0 or more");
  if ((client.certFile === "") !== (client.keyFile === ""))
    throw new Error("cert file and key file go together");
  return Object.freeze(client);
}
