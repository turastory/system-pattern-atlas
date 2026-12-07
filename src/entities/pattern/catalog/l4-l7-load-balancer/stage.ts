import {
  type Backend,
  countsAt,
  failedAt,
  type Run,
  type SimRequest,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** How long one leg of a request's trip takes on screen, in ms. */
export const LEG_MS = 180;
/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 1600;

export type Leg =
  | { readonly kind: "toLb"; readonly t: number }
  | {
      readonly kind: "toBackend";
      readonly backend: Backend;
      readonly t: number;
      readonly ok: boolean;
    };

/**
 * Where a request is `ms` into the run: on its way to the balancer, on a leg to a backend (one
 * leg per backend tried), or null once it has been answered or before it starts.
 */
export function legAt(request: SimRequest, ms: number): Leg | null {
  const elapsed = ms - request.at;
  if (elapsed < 0) return null;
  if (elapsed < LEG_MS) return { kind: "toLb", t: elapsed / LEG_MS };
  const index = Math.floor((elapsed - LEG_MS) / LEG_MS);
  const backend = request.tried[index];
  if (backend === undefined) return null;
  const isLast = index === request.tried.length - 1;
  return {
    kind: "toBackend",
    backend,
    t: (elapsed - LEG_MS - index * LEG_MS) / LEG_MS,
    ok: !isLast || request.status < 500,
  };
}

/** When a request has been answered, from the start of the run. */
export const doneAt = (request: SimRequest): number =>
  request.at + LEG_MS * (1 + request.tried.length);

/** Answered requests and failures per backend by `ms`, counting only finished trips. */
export function tallyAt(run: Run, ms: number) {
  const finished = { ...run, requests: run.requests.filter((r) => doneAt(r) <= ms) };
  const failedBy: Record<Backend, number> = { a: 0, b: 0, c: 0 };
  for (const request of finished.requests)
    if (request.status >= 500) failedBy[request.tried.at(-1) ?? "a"] += 1;
  return {
    counts: countsAt(finished),
    failedBy,
    failed: failedAt(finished),
    done: finished.requests.length,
  };
}

/** When the last request of a run has been answered. */
export const runEnd = (run: Run): number => Math.max(0, ...run.requests.map(doneAt));
