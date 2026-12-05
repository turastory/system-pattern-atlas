import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  extraLoad,
  frameAt,
  isSlowRequest,
  percentile,
  predictedShare,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";

describe("tail latency simulation", () => {
  it("finishes each request at its slowest leaf and starts the next after the gap", () => {
    const run = simulate(BASE_PARAMS);
    for (const request of run.requests)
      expect(request.latencyMs).toBe(Math.max(...request.calls.map((call) => call.latencyMs)));
    const [first, second] = run.requests;
    expect(second?.startAt).toBe((first?.latencyMs ?? 0) + BASE_PARAMS.gapMs);
  });

  it("predicts 63% slow requests for 100 leaves slow one call in 100", () => {
    expect(Math.round(predictedShare(BASE_PARAMS) * 100)).toBe(63);
    expect(Math.round(predictedShare({ ...BASE_PARAMS, leaves: 1 }) * 100)).toBe(1);
  });

  it("marks a request slow only when it waited on a slow call", () => {
    const run = simulate(BASE_PARAMS);
    for (const request of run.requests)
      expect(isSlowRequest(request)).toBe(request.latencyMs === BASE_PARAMS.slowMs);
  });

  it("skips the slowest calls when answering with fewer leaves", () => {
    const run = simulate({ ...BASE_PARAMS, need: 95 });
    for (const request of run.requests) {
      expect(request.calls.filter((call) => !call.skipped)).toHaveLength(95);
      const kept = request.calls.filter((call) => !call.skipped).map((call) => call.latencyMs);
      const skipped = request.calls.filter((call) => call.skipped).map((call) => call.latencyMs);
      expect(Math.max(...kept)).toBeLessThanOrEqual(Math.min(...skipped));
    }
  });

  it("sends a hedge only for calls still out at hedgeAfterMs", () => {
    const run = simulate({ ...BASE_PARAMS, hedgeAfterMs: 100 });
    for (const call of run.requests.flatMap((request) => request.calls)) {
      if (call.source === "hedge") expect(call.latencyMs).toBeGreaterThan(100);
      if (!call.hedged) expect(call.latencyMs).toBeLessThanOrEqual(BASE_PARAMS.fastMaxMs);
    }
    expect(extraLoad(run)).toBeGreaterThan(0);
  });

  it("puts a leaf on probation after slow calls and lets its replica answer", () => {
    const run = simulate({
      ...BASE_PARAMS,
      pSlow: 0,
      badLeaf: { leaf: 37, pSlow: 0.5 },
      probation: { window: 4, slowCalls: 2 },
    });
    const caught = run.requests.findIndex((request) => request.probation.includes(37));
    expect(caught).toBeGreaterThan(0);
    const later = run.requests[caught];
    expect(later?.calls[37]?.source).toBe("replica");
    expect(later?.calls[37]?.isSlow).toBe(false);
  });

  it("replays the thumbnail run the same way every time", () => {
    const first = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
    const second = simulate(THUMBNAIL_SCENARIO.params, THUMBNAIL_SCENARIO.seed);
    expect(second).toEqual(first);
    expect(first.requests.filter(isSlowRequest)).toHaveLength(10);
    expect(percentile(first, 0.5)).toBe(400);
  });

  it("shows the request in flight and the finished ones at a given time", () => {
    const run = simulate(BASE_PARAMS);
    const third = run.requests[2];
    const frame = frameAt(run, (third?.startAt ?? 0) + 5);
    expect(frame.current?.id).toBe(2);
    expect(frame.finished).toHaveLength(2);
  });
});
