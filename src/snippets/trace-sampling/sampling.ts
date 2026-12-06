/**
 * Two places to decide which traces to keep.
 *
 * Head sampling decides when the root span starts, before anything about the request is known.
 * `isRatioSampled` is the OpenTelemetry Go SDK's TraceIDRatioBased test: take the last 8 bytes of
 * the trace ID as a big-endian integer, shift right by one, and keep the trace when the result is
 * below ratio * 2^63. Every service that runs the same test on the same trace ID agrees.
 * `shouldSample` with a `parent` sampler follows the incoming sampled flag instead, so a child
 * service never records spans for a trace its caller dropped.
 *
 * Tail sampling decides after the trace's spans have been collected. `tailKeeps` applies the
 * Collector tail_sampling policies used on this page: keep the trace when any policy says sample
 * (status_code ERROR, latency over threshold_ms, or probabilistic). The Collector's probabilistic
 * policy hashes the trace ID with FNV-1a; this file reuses the ratio test for brevity.
 */

export type Sampler =
  | { readonly kind: "always" }
  | { readonly kind: "never" }
  | { readonly kind: "ratio"; readonly ratio: number }
  /** ParentBased: follow the parent's sampled flag; use `root` when there is no parent. */
  | { readonly kind: "parent"; readonly root: Sampler };

const TWO_63 = 2n ** 63n;

/** TraceIDRatioBased on a 32-hex-digit trace ID. */
export function isRatioSampled(traceId: string, ratio: number): boolean {
  if (ratio >= 1) return true;
  if (ratio <= 0) return false;
  const bound = BigInt(Math.floor(ratio * Number(TWO_63)));
  const low = BigInt(`0x${traceId.slice(16, 32)}`) >> 1n;
  return low < bound;
}

/** The decision for a new span; `parentSampled` is undefined for a root span. */
export function shouldSample(sampler: Sampler, traceId: string, parentSampled?: boolean): boolean {
  switch (sampler.kind) {
    case "always":
      return true;
    case "never":
      return false;
    case "ratio":
      return isRatioSampled(traceId, sampler.ratio);
    case "parent":
      return parentSampled ?? shouldSample(sampler.root, traceId);
  }
}

export type TailPolicy =
  | { readonly type: "status_code"; readonly statusCodes: readonly "ERROR"[] }
  | { readonly type: "latency"; readonly thresholdMs: number }
  | { readonly type: "probabilistic"; readonly samplingPercentage: number };

/** What a tail sampler knows once the trace's spans are in. */
export interface CollectedTrace {
  readonly traceId: string;
  readonly hasError: boolean;
  /** From the earliest span start to the latest span end. */
  readonly durationMs: number;
}

export function tailKeeps(trace: CollectedTrace, policies: readonly TailPolicy[]): boolean {
  return policies.some((policy) => {
    switch (policy.type) {
      case "status_code":
        return trace.hasError && policy.statusCodes.includes("ERROR");
      case "latency":
        return trace.durationMs > policy.thresholdMs;
      case "probabilistic":
        return isRatioSampled(trace.traceId, policy.samplingPercentage / 100);
    }
  });
}

/** The policies in tail-sampling.yaml. */
export const PAGE_POLICIES: readonly TailPolicy[] = [
  { type: "status_code", statusCodes: ["ERROR"] },
  { type: "latency", thresholdMs: 200 },
  { type: "probabilistic", samplingPercentage: 1 },
];
