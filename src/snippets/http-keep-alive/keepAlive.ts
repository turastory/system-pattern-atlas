/**
 * Reusing HTTP/1.1 connections from Node.js.
 *
 * - `new http.Agent()` does not keep connections (keepAlive defaults to false); `http.globalAgent`
 *   does since Node.js 19, with a 5 s socket timeout. An agent that keeps connections holds up
 *   to `maxFreeSockets` idle sockets per host and hands them out again.
 * - The agent's `timeout` is also how long an idle socket may wait for its next request. Keep it
 *   shorter than the server's idle timeout (nginx keepalive_timeout, a load balancer's idle
 *   timeout), so the client drops the connection first and never sends a request on a socket
 *   the server is closing.
 * - When the server sends `Keep-Alive: timeout=N`, Node.js shortens a nonzero `timeout` to
 *   N seconds minus `agentKeepAliveTimeoutBuffer` (1 s by default). A Node.js server sends that
 *   header from its `keepAliveTimeout` (5 s by default).
 */
import http from "node:http";

/** Idle timeout for a client of a server that closes idle connections after `serverIdleMs`. */
export function clientIdleTimeoutMs(serverIdleMs: number, marginMs = 1_000): number {
  return Math.max(serverIdleMs - marginMs, Math.floor(serverIdleMs / 2));
}

export interface KeepAliveOptions {
  /** Requests to one host at once; that many idle sockets stay open between bursts. */
  readonly concurrency: number;
  /** The server's idle timeout in ms, e.g. 75_000 for nginx's default keepalive_timeout. */
  readonly serverIdleMs: number;
}

/** An agent that keeps connections and drops idle ones before the server does. */
export function keepAliveAgent({ concurrency, serverIdleMs }: KeepAliveOptions): http.Agent {
  return new http.Agent({
    keepAlive: true,
    maxSockets: concurrency,
    maxFreeSockets: concurrency,
    timeout: clientIdleTimeoutMs(serverIdleMs),
  });
}

/** GET `url` through `agent` and read the whole body, so the socket goes back to the pool. */
export function get(url: string, agent: http.Agent): Promise<string> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { agent }, (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => (body += chunk));
        res.on("end", () => resolve(body));
      })
      .on("error", reject);
  });
}
