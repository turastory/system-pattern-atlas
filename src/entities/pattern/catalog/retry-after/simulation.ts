import { createRng } from "@/shared/sim/rng";
import {
  CONFIG_NAMES,
  retryAfterHeader,
  retryDelay,
  SlotPlanner,
  type ClientPolicy,
} from "@/snippets/retry-after/retryAfter";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two clients hit a rate limit that resets at 3 s.
 * - Start: both get 429 at 0 s.
 * - Event: the top client has no hint and retries after 0.25, 0.5, 1 and 2 s; the bottom one got
 *   Retry-After: 3 and waits once.
 * - Notice: the top client collects four 429s and gets through at 3.75 s; the bottom one gets
 *   through at 3 s with a single 429.
 */

/**
 * Retry-After simulation: clients call a server that rejects until `openAtMs` and afterwards
 * takes `perSecond` requests in each whole second. A rejected client waits as the client example
 * decides (`retryDelay`) and tries again, up to `maxAttempts`.
 *
 * The server's hint on a rejection:
 * - "none": no Retry-After;
 * - "same": delay-seconds to the moment it expects room (the reopening, or the next second);
 * - "spread": each rejected client gets the earliest second that still has room (SlotPlanner).
 *
 * The whole run is computed up front; a scene shows the events up to its clock.
 */

export { CONFIG_NAMES };

export type Hint = "none" | "same" | "spread";

export interface SimulationParams {
  readonly clients: number;
  /** Client i makes its first attempt at i x startEveryMs. */
  readonly startEveryMs: number;
  /** The server rejects every request before this time. */
  readonly openAtMs: number;
  /** Requests the server takes in each whole second once open. */
  readonly perSecond: number;
  readonly rejectStatus: 429 | 503;
  readonly hint: Hint;
  readonly client: ClientPolicy;
  /** Attempts per client, the first included. */
  readonly maxAttempts: number;
  /** Seed for the client's Retry-After jitter. */
  readonly seed: number;
}

export interface Attempt {
  readonly client: number;
  readonly at: number;
  readonly status: 200 | 429 | 503;
  /** Retry-After sent with a rejection, in seconds. */
  readonly retryAfter?: number;
  /** When this client tries again, and why it waits that long. */
  readonly next?: { readonly at: number; readonly from: "retry-after" | "backoff" };
}

export interface ClientRun {
  readonly id: number;
  readonly attempts: readonly Attempt[];
  /** When it got a 200, or undefined if it gave up. */
  readonly doneAt?: number;
}

export interface RunResult {
  readonly params: SimulationParams;
  readonly clients: readonly ClientRun[];
  /** Every attempt in time order. */
  readonly attempts: readonly Attempt[];
}

/** The story's client: Envoy retry_back_off 0.25s to 2s, Retry-After honoured up to 15 s. */
export const CLIENT: ClientPolicy = {
  baseMs: 250,
  maxMs: 2000,
  maxRetryAfterMs: 15_000,
  retryAfterJitter: 0,
};

export function run(params: SimulationParams): RunResult {
  const random = createRng(params.seed);
  const planner = new SlotPlanner(params.openAtMs, params.perSecond);
  const taken = new Map<number, number>();
  const attempts: Attempt[][] = Array.from({ length: params.clients }, () => []);
  const nextAt: (number | undefined)[] = attempts.map((_, i) => i * params.startEveryMs);
  const doneAt: (number | undefined)[] = attempts.map(() => undefined);
  const all: Attempt[] = [];

  for (;;) {
    // The earliest pending attempt; ties go to the lower client id.
    let id = -1;
    nextAt.forEach((at, i) => {
      if (at !== undefined && (id < 0 || at < (nextAt[id] ?? Infinity))) id = i;
    });
    const at = nextAt[id];
    if (id < 0 || at === undefined) break;
    const own = attempts[id] ?? [];

    const second = Math.floor(at / 1000);
    const used = taken.get(second) ?? 0;
    let attempt: Attempt;
    if (at >= params.openAtMs && used < params.perSecond) {
      taken.set(second, used + 1);
      attempt = { client: id, at, status: 200 };
      nextAt[id] = undefined;
      doneAt[id] = at;
    } else {
      const retryAfter =
        params.hint === "none"
          ? undefined
          : params.hint === "spread"
            ? planner.assign(at)
            : Number(retryAfterHeader(Math.max(params.openAtMs, (second + 1) * 1000) - at));
      const retry = own.length; // retries so far: attempts made before this one
      if (own.length + 1 >= params.maxAttempts) {
        attempt = { client: id, at, status: params.rejectStatus, ...withHint(retryAfter) };
        nextAt[id] = undefined;
      } else {
        const delay = retryDelay(
          params.client,
          retry,
          retryAfter === undefined ? undefined : retryAfter * 1000,
          random,
        );
        const next = { at: at + Math.round(delay.ms), from: delay.from };
        attempt = { client: id, at, status: params.rejectStatus, ...withHint(retryAfter), next };
        nextAt[id] = next.at;
      }
    }
    own.push(attempt);
    all.push(attempt);
  }

  return {
    params,
    clients: attempts.map((own, id) => ({
      id,
      attempts: own,
      ...(doneAt[id] === undefined ? {} : { doneAt: doneAt[id] }),
    })),
    attempts: all,
  };
}

function withHint(retryAfter: number | undefined): { retryAfter?: number } {
  return retryAfter === undefined ? {} : { retryAfter };
}

/** Rejections in the run. */
export function rejections(result: RunResult): number {
  return result.attempts.filter((a) => a.status !== 200).length;
}

/** When the last client got through, or undefined if one gave up. */
export function lastSuccess(result: RunResult): number | undefined {
  if (result.clients.some((c) => c.doneAt === undefined)) return undefined;
  return Math.max(...result.clients.map((c) => c.doneAt ?? 0));
}

/** One client meets a rate limit that resets at 3 s. */
export const SINGLE: Omit<SimulationParams, "hint"> = {
  clients: 1,
  startEveryMs: 0,
  openAtMs: 3000,
  perSecond: 100,
  rejectStatus: 429,
  client: CLIENT,
  maxAttempts: 6,
  seed: 1,
};

/**
 * Twenty clients get 503 during an outage that ends at 3 s; the server then takes 5 requests per
 * second.
 */
export const HERD: Omit<SimulationParams, "hint"> = {
  clients: 20,
  startEveryMs: 10,
  openAtMs: 3000,
  perSecond: 5,
  rejectStatus: 503,
  client: CLIENT,
  maxAttempts: 10,
  seed: 7,
};

export const THUMBNAIL_SCENARIO = {
  runs: [
    { ...SINGLE, hint: "none" },
    { ...SINGLE, hint: "same" },
  ],
  /** The axis and the run end at 4.5 s; the last frame then holds. */
  runMs: 4_500,
  periodMs: 6_000,
  /** Shown when motion is reduced: both clients through. */
  stillAtMs: 4_500,
} as const satisfies {
  runs: readonly SimulationParams[];
  runMs: number;
  periodMs: number;
  stillAtMs: number;
};
