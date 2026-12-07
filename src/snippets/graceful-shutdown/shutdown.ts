import type { IncomingMessage, RequestListener, Server, ServerResponse } from "node:http";

/**
 * Graceful shutdown for a Node.js HTTP server, the same steps as shutdown.go:
 * on SIGTERM, fail readiness, keep serving for `delayMs` (0 when a preStop sleep already waits),
 * then stop accepting connections, ask keep-alive clients to leave with `Connection: close`,
 * close idle connections, and wait for active requests up to `timeoutMs`. Requests still
 * running after that are cut off.
 */
export interface ShutdownOptions {
  readonly delayMs: number;
  readonly timeoutMs: number;
}

export interface Drain {
  /** Wraps the app: counts requests and adds `Connection: close` once the drain starts. */
  readonly handler: (app: RequestListener) => RequestListener;
  /** What /readyz should answer. */
  readonly ready: () => boolean;
  readonly inFlight: () => number;
  /** Runs the shutdown; resolves "drained" or "cut" (some requests outlasted the timeout). */
  readonly shutdown: (server: Server) => Promise<"drained" | "cut">;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createDrain(options: ShutdownOptions): Drain {
  let stopping = false;
  let closing = false;
  let inFlight = 0;
  return {
    handler: (app) => (req: IncomingMessage, res: ServerResponse) => {
      inFlight += 1;
      res.once("close", () => (inFlight -= 1));
      // Headers go out in writeHead (res.end calls it too). A response that starts after the
      // drain began says Connection: close, and Node closes the connection after it.
      const writeHead = res.writeHead.bind(res);
      res.writeHead = ((...args: Parameters<ServerResponse["writeHead"]>) => {
        if (closing) res.setHeader("Connection", "close");
        return writeHead(...args);
      }) as ServerResponse["writeHead"];
      app(req, res);
    },
    ready: () => !stopping,
    inFlight: () => inFlight,
    shutdown: async (server) => {
      stopping = true;
      await sleep(options.delayMs);
      closing = true;
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeIdleConnections();
      const result = await Promise.race([
        closed.then(() => "drained" as const),
        sleep(options.timeoutMs).then(() => "cut" as const),
      ]);
      if (result === "cut") {
        server.closeAllConnections();
        await closed;
      }
      return result;
    },
  };
}

/**
 * Whether a shutdown fits in Kubernetes' grace period. The kubelet runs the preStop hook, then
 * sends SIGTERM; when terminationGracePeriodSeconds runs out it sends SIGKILL. The app's delay
 * and drain timeout come after the preStop sleep, so all three must fit.
 */
export function shutdownBudget({
  preStopSeconds,
  delaySeconds = 0,
  timeoutSeconds,
  terminationGracePeriodSeconds = 30,
}: {
  readonly preStopSeconds: number;
  readonly delaySeconds?: number;
  readonly timeoutSeconds: number;
  readonly terminationGracePeriodSeconds?: number;
}): { readonly neededSeconds: number; readonly spareSeconds: number; readonly fits: boolean } {
  const neededSeconds = preStopSeconds + delaySeconds + timeoutSeconds;
  const spareSeconds = terminationGracePeriodSeconds - neededSeconds;
  return { neededSeconds, spareSeconds, fits: spareSeconds >= 0 };
}
