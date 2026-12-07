/**
 * Client-side service discovery against Consul: keep the passing instances of a service with
 * blocking queries, and spread requests over them.
 *
 * - watchService(): long-polls /v1/health/service/<name>?passing=true with the last
 *   X-Consul-Index, so the call returns as soon as the list changes (or `wait` passes).
 * - nextIndex(): Consul's rules for the next index. Reset when it goes backwards, and never
 *   block on 0.
 * - pick(): round robin over the current list.
 *
 * https://developer.hashicorp.com/consul/api-docs/features/blocking
 * https://developer.hashicorp.com/consul/api-docs/health
 * The entry's scenes replay a Go client that applies the same rules, recorded with Consul 1.22
 * (research/verify/service-discovery).
 */

export interface Instance {
  readonly address: string;
  readonly port: number;
}

/** The index for the next blocking query, given the one sent and the one Consul returned. */
export function nextIndex(sent: number, returned: number): number {
  const next = returned < sent ? 0 : returned;
  return Math.max(next, 1);
}

/** The instance request number `n` goes to, round robin. */
export function pick<T>(list: readonly T[], n: number): T | undefined {
  return list.length === 0 ? undefined : list[n % list.length];
}

interface HealthEntry {
  readonly Service: { readonly Address: string; readonly Port: number };
}

/**
 * Calls `onChange` with the passing instances every time a blocking query returns, until
 * `signal` aborts. Waits `retryMs` after a failed call instead of spinning.
 */
export async function watchService(options: {
  readonly consul: string;
  readonly service: string;
  readonly onChange: (instances: Instance[]) => void;
  readonly signal: AbortSignal;
  readonly wait?: string;
  readonly retryMs?: number;
  readonly fetch?: typeof fetch;
}): Promise<void> {
  const get = options.fetch ?? fetch;
  let index = 1;
  while (!options.signal.aborted) {
    const url = `${options.consul}/v1/health/service/${encodeURIComponent(options.service)}?passing=true&index=${index}&wait=${options.wait ?? "30s"}`;
    try {
      const res = await get(url, { signal: options.signal });
      if (!res.ok) throw new Error(`consul ${res.status}`);
      const entries = (await res.json()) as HealthEntry[];
      index = nextIndex(index, Number(res.headers.get("X-Consul-Index") ?? 0));
      options.onChange(
        entries.map((entry) => ({ address: entry.Service.Address, port: entry.Service.Port })),
      );
    } catch (error) {
      if (options.signal.aborted) return;
      void error;
      await new Promise((done) => setTimeout(done, options.retryMs ?? 1_000));
    }
  }
}
