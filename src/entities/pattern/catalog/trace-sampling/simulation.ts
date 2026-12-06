import { createRng } from "@/shared/sim/rng";
import {
  isRatioSampled,
  PAGE_POLICIES,
  shouldSample,
  tailKeeps,
  type Sampler,
  type TailPolicy,
} from "@/snippets/trace-sampling/sampling";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: traces arrive one after another on two lanes; a few are errors (red) or slow (amber).
 * - Event: on the top lane a head sampler decides at the root, by trace ID; on the bottom lane a
 *   tail sampler holds each trace for decision_wait, then applies its policies.
 * - Notice: the head lane keeps a few grey traces and drops the red ones; the tail lane keeps
 *   every red and amber trace and drops most grey ones.
 */

/**
 * A stream of requests through gateway, orders and payments, as the traces they produce.
 * Model rules:
 * - Trace i starts at i * `gapMs`. Its trace ID is 32 hex digits from a seeded RNG.
 * - With probability `pError` it ends in an error, with `pSlow` it is slow (payments runs
 *   fraud.check); otherwise it is ok. Ok and error traces have 7 spans and last `fastMs`; slow
 *   traces have 8 spans and last `slowMs`. These are the span counts of the recorded runs.
 * - A strategy keeps or drops whole traces: keep-all, head (ParentBased(TraceIDRatioBased) at the
 *   root, so every service follows it), or tail (the Collector policies on the whole trace).
 * - The probabilistic tail policy reuses the trace ID ratio test (sampling.ts); the Collector
 *   hashes the trace ID with FNV-1a instead, so it picks different traces at the same rate.
 * Numbers this model produces are about the model, not about any real system.
 */

export type TraceKind = "ok" | "slow" | "error";

export interface TraceItem {
  readonly id: number;
  readonly traceId: string;
  readonly kind: TraceKind;
  readonly spans: number;
  readonly startMs: number;
  readonly durationMs: number;
}

export interface TrafficParams {
  readonly count: number;
  readonly gapMs: number;
  readonly pError: number;
  readonly pSlow: number;
  readonly fastMs: number;
  readonly slowMs: number;
}

function hex32(random: () => number): string {
  let out = "";
  for (let i = 0; i < 4; i += 1)
    out += Math.floor(random() * 2 ** 32)
      .toString(16)
      .padStart(8, "0");
  return out;
}

export function traffic(params: TrafficParams, seed = 1): TraceItem[] {
  const random = createRng(seed);
  return Array.from({ length: params.count }, (_, id) => {
    const traceId = hex32(random);
    const x = random();
    const kind: TraceKind =
      x < params.pError ? "error" : x < params.pError + params.pSlow ? "slow" : "ok";
    return {
      id,
      traceId,
      kind,
      spans: kind === "slow" ? 8 : 7,
      startMs: id * params.gapMs,
      durationMs: kind === "slow" ? params.slowMs : params.fastMs,
    };
  });
}

export type Strategy =
  | { readonly kind: "keep-all" }
  | { readonly kind: "head"; readonly ratio: number }
  | { readonly kind: "tail"; readonly policies: readonly TailPolicy[]; readonly waitMs: number };

export function isKept(item: TraceItem, strategy: Strategy): boolean {
  if (strategy.kind === "keep-all") return true;
  if (strategy.kind === "head") return isRatioSampled(item.traceId, strategy.ratio);
  return tailKeeps(
    { traceId: item.traceId, hasError: item.kind === "error", durationMs: item.durationMs },
    strategy.policies,
  );
}

/** When the strategy has decided about a trace: at its start for head, after the wait for tail. */
export function decidedAtMs(item: TraceItem, strategy: Strategy): number {
  return strategy.kind === "tail" ? item.startMs + strategy.waitMs : item.startMs;
}

export interface Summary {
  readonly traces: number;
  readonly kept: number;
  readonly spans: number;
  readonly keptSpans: number;
  readonly errors: number;
  readonly keptErrors: number;
  readonly slow: number;
  readonly keptSlow: number;
}

export function summarize(items: readonly TraceItem[], strategy: Strategy): Summary {
  const kept = items.filter((item) => isKept(item, strategy));
  const count = (list: readonly TraceItem[], kind: TraceKind) =>
    list.filter((item) => item.kind === kind).length;
  return {
    traces: items.length,
    kept: kept.length,
    spans: items.reduce((sum, item) => sum + item.spans, 0),
    keptSpans: kept.reduce((sum, item) => sum + item.spans, 0),
    errors: count(items, "error"),
    keptErrors: count(kept, "error"),
    slow: count(items, "slow"),
    keptSlow: count(kept, "slow"),
  };
}

export const SERVICES = ["gateway", "orders", "payments"] as const;

/** Which services record spans for a trace: the root's sampler, then each child's. */
export function recorded(item: TraceItem, root: Sampler, child: Sampler): boolean[] {
  const out: boolean[] = [];
  let parent: boolean | undefined;
  for (let i = 0; i < SERVICES.length; i += 1) {
    const sampled = shouldSample(i === 0 ? root : child, item.traceId, parent);
    out.push(sampled);
    parent = sampled;
  }
  return out;
}

/** Some services recorded the trace and others did not: a partial trace in the backend. */
export function isPartial(services: readonly boolean[]): boolean {
  return services.some(Boolean) && !services.every(Boolean);
}

export const ROOT_SAMPLER: Sampler = { kind: "parent", root: { kind: "ratio", ratio: 0.25 } };
export const PARENT_CHILD: Sampler = { kind: "parent", root: { kind: "always" } };
export const ALWAYS_CHILD: Sampler = { kind: "always" };

/** 40 traces, 120 ms apart; 10% errors and 10% slow so a loop shows several of each. */
export const STREAM: TrafficParams = {
  count: 40,
  gapMs: 120,
  pError: 0.1,
  pSlow: 0.1,
  fastMs: 12,
  slowMs: 312,
};
export const STREAM_SEED = 3;

export const KEEP_ALL: Strategy = { kind: "keep-all" };
export const HEAD: Strategy = { kind: "head", ratio: 0.1 };
export const TAIL: Strategy = { kind: "tail", policies: PAGE_POLICIES, waitMs: 1200 };

export interface Endpoint {
  readonly name: string;
  /** Requests per second. */
  readonly rate: number;
}

/** Two endpoints whose traffic differs by 100 times. */
export const ENDPOINTS: readonly Endpoint[] = [
  { name: "GET /search", rate: 1000 },
  { name: "POST /refund", rate: 10 },
];

/** Sampled traces per second for each endpoint under one fixed probability. */
export function fixedRate(endpoints: readonly Endpoint[], probability: number): number[] {
  return endpoints.map((endpoint) => endpoint.rate * probability);
}

/**
 * Adaptive sampling: a probability per endpoint so each yields `target` sampled traces per
 * second (capped at 1), as Jaeger's adaptive sampler aims at target_samples_per_second.
 */
export function adaptiveProbabilities(endpoints: readonly Endpoint[], target: number): number[] {
  return endpoints.map((endpoint) => Math.min(1, target / endpoint.rate));
}

export const THUMBNAIL_SCENARIO = {
  params: STREAM,
  seed: STREAM_SEED,
  head: HEAD,
  tail: TAIL,
} as const;
