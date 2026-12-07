/**
 * Where an L4 and an L7 load balancer make their choice, with round robin in both.
 *
 * - L4 (Envoy tcp_proxy, nginx stream, AWS NLB) picks a backend when a TCP connection opens and
 *   sends every byte of that connection there. It never sees the requests inside.
 * - L7 (Envoy's HTTP connection manager, nginx http, AWS ALB) parses each request, so it picks a
 *   backend per request, can route by path, and can retry a 5xx on another backend.
 *
 * The entry's story runs this code; research/verify/l4-l7-load-balancer records the same cases
 * with Envoy v1.36.4.
 */

/** Round robin: each call returns the next backend in order. */
export function roundRobin<T>(backends: readonly T[]): () => T {
  let next = 0;
  return () => {
    const backend = backends[next % backends.length];
    next += 1;
    if (backend === undefined) throw new Error("no backends");
    return backend;
  };
}

/** L4: the backend is fixed when the connection opens. */
export class L4Balancer<T> {
  private readonly pick: () => T;

  constructor(backends: readonly T[]) {
    this.pick = roundRobin(backends);
  }

  /** A new client connection, pinned to one backend for its whole life. */
  open(): { readonly backend: T } {
    return { backend: this.pick() };
  }
}

export interface L7Result<T> {
  /** Backends tried, in order; the last one's status is the answer. */
  readonly tried: readonly T[];
  readonly status: number;
}

export interface RetryPolicy {
  /** Extra attempts after the first (Envoy num_retries). */
  readonly numRetries: number;
  /** Skip backends this request already tried (Envoy's previous_hosts predicate). */
  readonly skipTried: boolean;
}

/** L7: a backend per request, and optionally a retry of a 5xx on another backend. */
export class L7Balancer<T> {
  private readonly pick: () => T;
  private readonly size: number;

  constructor(backends: readonly T[]) {
    this.pick = roundRobin(backends);
    this.size = backends.length;
  }

  route(
    send: (backend: T) => number,
    retry: RetryPolicy = { numRetries: 0, skipTried: true },
  ): L7Result<T> {
    const tried: T[] = [];
    let status = 0;
    for (let attempt = 0; attempt <= retry.numRetries; attempt += 1) {
      let backend = this.pick();
      // Envoy tries host selection a few more times when the predicate rejects a host.
      for (let skip = 0; retry.skipTried && tried.includes(backend) && skip < this.size; skip += 1)
        backend = this.pick();
      tried.push(backend);
      status = send(backend);
      if (status < 500) break;
    }
    return { tried, status };
  }
}

export interface ProxyHeader {
  readonly sourceIp: string;
  readonly sourcePort: number;
}

/**
 * Reads a PROXY protocol v1 line, the text an L4 balancer can write before the client's bytes so
 * the backend learns the client's address. Returns null for "PROXY UNKNOWN" and throws for
 * anything else that is not a valid v1 line.
 */
export function parseProxyV1(line: string): ProxyHeader | null {
  if (!line.endsWith("\r\n") || line.length > 107) throw new Error("not a PROXY v1 line");
  const fields = line.slice(0, -2).split(" ");
  if (fields[0] === "PROXY" && fields[1] === "UNKNOWN") return null;
  const [magic, family, sourceIp, , sourcePort] = fields;
  const port = Number(sourcePort);
  if (
    fields.length !== 6 ||
    magic !== "PROXY" ||
    (family !== "TCP4" && family !== "TCP6") ||
    !sourceIp ||
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65_535
  )
    throw new Error("not a PROXY v1 line");
  return { sourceIp, sourcePort: port };
}
