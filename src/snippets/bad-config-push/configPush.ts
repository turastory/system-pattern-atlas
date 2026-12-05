/**
 * Two guards against a bad configuration push.
 *
 * - `ConfigHolder` (on each server): checks a new config before applying it. On failure it
 *   keeps running the last known good config and returns the error, so the pusher can see the
 *   rejection (as an Envoy xDS client NACKs an update and reports its previous version).
 * - `rollout` (in the pusher): sends a config wave by wave, polls the health of every server it
 *   has reached during each bake time, and on the first unhealthy server stops and pushes the
 *   previous config back to the servers it reached.
 */

export type Validate<T> = (raw: unknown) => { ok: true; value: T } | { ok: false; error: string };

export class ConfigHolder<T> {
  #current: T;
  #version: number;
  readonly #validate: Validate<T>;

  constructor(initial: T, validate: Validate<T>) {
    this.#current = initial;
    this.#version = 1;
    this.#validate = validate;
  }

  get current(): T {
    return this.#current;
  }

  get version(): number {
    return this.#version;
  }

  /** Applies `raw` if it validates; otherwise keeps the last known good config. */
  apply(raw: unknown): { applied: true; version: number } | { applied: false; error: string } {
    const result = this.#validate(raw);
    if (!result.ok) return { applied: false, error: result.error };
    this.#current = result.value;
    this.#version += 1;
    return { applied: true, version: this.#version };
  }
}

export interface RolloutOptions<Target> {
  /** Sends the new config to one server; resolves false if the server rejected it. */
  readonly push: (target: Target) => Promise<boolean>;
  readonly healthy: (target: Target) => Promise<boolean>;
  /** Sends the previous config back to one server. */
  readonly rollback: (target: Target) => Promise<void>;
  /** How long to watch each wave before the next one starts. */
  readonly bakeMs: number;
  readonly pollMs: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

export interface RolloutResult<Target> {
  readonly reached: readonly Target[];
  /** Why the rollout stopped, or null when every wave went out. */
  readonly haltedBy: { readonly target: Target; readonly reason: "rejected" | "unhealthy" } | null;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function rollout<Target>(
  waves: readonly (readonly Target[])[],
  options: RolloutOptions<Target>,
): Promise<RolloutResult<Target>> {
  const sleep = options.sleep ?? realSleep;
  const now = options.now ?? Date.now;
  const reached: Target[] = [];
  const halt = async (target: Target, reason: "rejected" | "unhealthy") => {
    for (const done of reached) await options.rollback(done);
    return { reached, haltedBy: { target, reason } };
  };

  for (const wave of waves) {
    for (const target of wave) {
      reached.push(target);
      if (!(await options.push(target))) return halt(target, "rejected");
    }
    const until = now() + options.bakeMs;
    do {
      for (const target of reached) {
        if (!(await options.healthy(target))) return halt(target, "unhealthy");
      }
      await sleep(options.pollMs);
    } while (now() < until);
  }
  return { reached, haltedBy: null };
}
