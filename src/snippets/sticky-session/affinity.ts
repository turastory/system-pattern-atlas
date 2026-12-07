/**
 * Picking a backend with session affinity, the way load balancers do it, plus the two places a
 * session can live. The page's scenes run this code.
 *
 * - "none": round robin, no affinity.
 * - "cookie": the balancer names the chosen backend in a cookie (nginx `sticky cookie`, AWS ALB
 *   `AWSALB`). A cookie for a backend that is gone counts as no cookie: pick again, set a new one.
 * - "client-ip": the client address picks the backend. nginx `ip_hash` hashes the first three
 *   octets of an IPv4 address, so every client behind one NAT address lands on one backend.
 * - "cookie-hash": a hash of a cookie value picks the backend (Envoy `hash_policy.cookie` with a
 *   ring hash or Maglev). Adding a backend moves some keys, and their sessions with them.
 */

export type Policy = "none" | "cookie" | "client-ip" | "cookie-hash";

export interface AffinityRequest {
  /** The affinity cookie the client sent, if any. */
  readonly cookie?: string;
  readonly clientIp: string;
}

export interface Pick {
  readonly backend: string;
  /** A cookie value to set on the response, when the balancer made a new binding. */
  readonly setCookie?: string;
}

/** FNV-1a over the text, then MurmurHash3's 32-bit finalizer to mix the last characters in. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The part of a client address that ip_hash uses: the first three octets of IPv4. */
export function ipHashKey(ip: string): string {
  const octets = ip.split(".");
  return octets.length === 4 ? octets.slice(0, 3).join(".") : ip;
}

/**
 * Rendezvous hashing: the backend with the highest hash of (key, backend). Adding a backend moves
 * only the keys the new backend wins, about 1/n of them.
 */
export function rendezvous(key: string, backends: readonly string[]): string {
  let best = backends[0] ?? "";
  let bestScore = -1;
  for (const backend of backends) {
    const score = hash32(`${key}|${backend}`);
    if (score > bestScore) {
      best = backend;
      bestScore = score;
    }
  }
  return best;
}

export class AffinityBalancer {
  private backends: string[];
  private next = 0;

  constructor(
    readonly policy: Policy,
    backends: readonly string[],
  ) {
    this.backends = [...backends];
  }

  get current(): readonly string[] {
    return this.backends;
  }

  /** Replace the backend list, as a config reload or a discovery update would. */
  setBackends(backends: readonly string[]): void {
    this.backends = [...backends];
  }

  private roundRobin(): string {
    const backend = this.backends[this.next % this.backends.length] ?? "";
    this.next++;
    return backend;
  }

  pick(request: AffinityRequest): Pick {
    switch (this.policy) {
      case "none":
        return { backend: this.roundRobin() };
      case "cookie": {
        if (request.cookie && this.backends.includes(request.cookie))
          return { backend: request.cookie };
        const backend = this.roundRobin();
        return { backend, setCookie: backend };
      }
      case "client-ip": {
        const key = ipHashKey(request.clientIp);
        return { backend: this.backends[hash32(key) % this.backends.length] ?? "" };
      }
      case "cookie-hash": {
        // Like Envoy with a cookie ttl: a missing cookie gets a generated value first.
        const key = request.cookie ?? `${request.clientIp}#${this.next++}`;
        return {
          backend: rendezvous(key, this.backends),
          ...(request.cookie ? {} : { setCookie: key }),
        };
      }
    }
  }
}

/** Where sessions live: in each backend's memory, or in one store every backend reads. */
export class Sessions {
  private readonly byBackend = new Map<string, Set<string>>();
  private readonly shared = new Set<string>();

  constructor(readonly place: "memory" | "store") {}

  create(backend: string, sessionId: string): void {
    if (this.place === "store") {
      this.shared.add(sessionId);
      return;
    }
    const set = this.byBackend.get(backend) ?? new Set<string>();
    set.add(sessionId);
    this.byBackend.set(backend, set);
  }

  /** Whether `backend` can find the session: 200 or 401. */
  has(backend: string, sessionId: string): boolean {
    return this.place === "store"
      ? this.shared.has(sessionId)
      : (this.byBackend.get(backend)?.has(sessionId) ?? false);
  }

  /** A backend removed or restarted: its in-memory sessions are gone. */
  drop(backend: string): void {
    this.byBackend.delete(backend);
  }

  count(backend: string): number {
    return this.place === "store" ? 0 : (this.byBackend.get(backend)?.size ?? 0);
  }
}
