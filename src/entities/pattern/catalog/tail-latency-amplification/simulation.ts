import { createRng } from "@/shared/sim/rng";
import { finishTime, slowShare } from "@/snippets/tail-latency-amplification/fanout";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a root sends user requests one after another; each fans out to 100 leaf servers that
 *   usually answer in 30 to 60 ms but take 400 ms one call in 100.
 * - Event: within almost every request one or two of the 100 leaves draw the slow answer.
 * - Notice: the request waits for that one amber leaf, so most bars in the latency strip are
 *   tall, close to the 63% that 1 - 0.99^100 predicts.
 */

/**
 * Tail latency amplification: one root, `leaves` leaf servers, user requests sent one after
 * another (the next starts `gapMs` after the last finished). Model rules:
 * - Each call to a leaf takes a seeded random time between `fastMinMs` and `fastMaxMs`, or
 *   `slowMs` with probability `pSlow`. `badLeaf` makes one leaf slow far more often.
 * - The request finishes when `need` leaves have answered (all of them by default); the slower
 *   calls are cancelled (`finishTime` from the TypeScript example).
 * - `hedgeAfterMs`: a call with no answer by then gets a copy on the leaf's replica, which draws
 *   its own time; the first answer counts (see hedged requests).
 * - `probation`: a leaf whose calls were slow `slowCalls` times in the last `window` requests is
 *   left out; its replica answers for it, while the leaf keeps getting shadow calls and comes
 *   back once its record is clean.
 * Numbers this model produces are about the model, not about any real system.
 */

export interface Probation {
  readonly window: number;
  readonly slowCalls: number;
}

export interface SimulationParams {
  /** Fan-out: leaf servers every request waits on. */
  readonly leaves: number;
  readonly requests: number;
  readonly gapMs: number;
  readonly fastMinMs: number;
  readonly fastMaxMs: number;
  readonly slowMs: number;
  readonly pSlow: number;
  readonly badLeaf: { readonly leaf: number; readonly pSlow: number } | null;
  /** Answers the request waits for; null waits for every leaf. */
  readonly need: number | null;
  readonly hedgeAfterMs: number | null;
  readonly probation: Probation | null;
}

export type CallSource = "leaf" | "replica" | "hedge";

export interface Call {
  readonly leaf: number;
  /** When the counted answer arrives, from the request's start. */
  readonly latencyMs: number;
  readonly isSlow: boolean;
  /** Who answered: the leaf, its replica standing in for a leaf on probation, or a hedge. */
  readonly source: CallSource;
  /** A hedge went out for this call at hedgeAfterMs. */
  readonly hedged: boolean;
  /** Not waited for: the request answered before this call came back. */
  readonly skipped: boolean;
}

export interface UserRequest {
  readonly id: number;
  readonly startAt: number;
  readonly latencyMs: number;
  readonly calls: readonly Call[];
  /** Leaves on probation while this request ran. */
  readonly probation: readonly number[];
}

export interface Run {
  readonly params: SimulationParams;
  readonly requests: readonly UserRequest[];
  /** When the last request finished. */
  readonly endMs: number;
}

/** A request is slow when it waited on at least one slow call. */
export const isSlowRequest = (request: UserRequest) =>
  request.calls.some((call) => call.isSlow && !call.skipped);

export function simulate(params: SimulationParams, seed = 1): Run {
  const random = createRng(seed);
  const draw = (pSlow: number) => {
    const isSlow = random() < pSlow;
    const latencyMs = isSlow
      ? params.slowMs
      : Math.round(params.fastMinMs + random() * (params.fastMaxMs - params.fastMinMs));
    return { isSlow, latencyMs };
  };
  const pOf = (leaf: number) =>
    params.badLeaf?.leaf === leaf ? params.badLeaf.pSlow : params.pSlow;
  /** Slow calls each leaf made in recent requests, newest last (shadow calls included). */
  const history: boolean[][] = Array.from({ length: params.leaves }, () => []);
  const requests: UserRequest[] = [];
  let at = 0;
  for (let id = 0; id < params.requests; id += 1) {
    const probation = params.probation
      ? history.flatMap((record, leaf) =>
          record.filter(Boolean).length >= (params.probation?.slowCalls ?? Infinity) ? [leaf] : [],
        )
      : [];
    const raw = Array.from({ length: params.leaves }, (_, leaf) => {
      const own = draw(pOf(leaf));
      history[leaf]?.push(own.isSlow);
      if (params.probation && (history[leaf]?.length ?? 0) > params.probation.window)
        history[leaf]?.shift();
      if (probation.includes(leaf)) {
        const stand = draw(params.pSlow);
        return { leaf, ...stand, source: "replica" as const, hedged: false };
      }
      const hedge = params.hedgeAfterMs;
      if (hedge !== null && own.latencyMs > hedge) {
        const copy = draw(params.pSlow);
        const copyAt = hedge + copy.latencyMs;
        return copyAt < own.latencyMs
          ? { leaf, latencyMs: copyAt, isSlow: copy.isSlow, source: "hedge" as const, hedged: true }
          : { leaf, ...own, source: "leaf" as const, hedged: true };
      }
      return { leaf, ...own, source: "leaf" as const, hedged: false };
    });
    const need = params.need ?? params.leaves;
    const latencyMs = finishTime(
      raw.map((call) => call.latencyMs),
      need,
    );
    // Ties at the finish line count as answered, so a request never skips more than it may.
    let answered = 0;
    const order = raw
      .map((call, index) => ({ index, latencyMs: call.latencyMs }))
      .sort((a, b) => a.latencyMs - b.latencyMs || a.index - b.index);
    const kept = new Set<number>();
    for (const item of order) {
      if (answered >= need) break;
      kept.add(item.index);
      answered += 1;
    }
    const calls = raw.map((call, index) => ({ ...call, skipped: !kept.has(index) }));
    requests.push({ id, startAt: at, latencyMs, calls, probation });
    at += latencyMs + params.gapMs;
  }
  return { params, requests, endMs: at - params.gapMs };
}

/** Share of user requests that waited on a slow call. */
export function slowRequestShare(run: Run): number {
  if (run.requests.length === 0) return 0;
  return run.requests.filter(isSlowRequest).length / run.requests.length;
}

/** The share 1 - (1 - pSlow)^leaves predicts for independent leaves. */
export function predictedShare(params: SimulationParams): number {
  return slowShare(params.pSlow, params.leaves);
}

/** The q-th percentile (0 to 1) of request latency, nearest rank. */
export function percentile(run: Run, q: number): number {
  const sorted = run.requests.map((request) => request.latencyMs).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  return sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] ?? 0;
}

/** Hedged copies as a share of calls. */
export function extraLoad(run: Run): number {
  const calls = run.requests.flatMap((request) => request.calls);
  return calls.length === 0 ? 0 : calls.filter((call) => call.hedged).length / calls.length;
}

/** What is on stage at `ms`: the request in flight (or the last one), and its calls' states. */
export function frameAt(run: Run, ms: number) {
  const current =
    [...run.requests].reverse().find((request) => request.startAt <= ms) ?? run.requests[0];
  const elapsed = current ? ms - current.startAt : 0;
  const finished = run.requests.filter((request) => request.startAt + request.latencyMs <= ms);
  return { current, elapsed, finished };
}

export const BASE_PARAMS: SimulationParams = {
  leaves: 100,
  requests: 16,
  gapMs: 60,
  fastMinMs: 30,
  fastMaxMs: 60,
  slowMs: 400,
  pSlow: 0.01,
  badLeaf: null,
  need: null,
  hedgeAfterMs: null,
  probation: null,
};

export const THUMBNAIL_SCENARIO = {
  params: BASE_PARAMS,
  seed: 1,
  /** Shown when motion is reduced: a request waiting on its one slow leaf. */
  stillAtMs: 0,
} as const;
