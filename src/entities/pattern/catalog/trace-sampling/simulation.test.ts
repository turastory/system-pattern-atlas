import { describe, expect, it } from "vitest";

import {
  adaptiveProbabilities,
  ALWAYS_CHILD,
  ENDPOINTS,
  fixedRate,
  HEAD,
  isPartial,
  KEEP_ALL,
  PARENT_CHILD,
  recorded,
  ROOT_SAMPLER,
  STREAM,
  STREAM_SEED,
  summarize,
  TAIL,
  THUMBNAIL_SCENARIO,
  traffic,
} from "@/entities/pattern/catalog/trace-sampling/simulation";

const items = traffic(STREAM, STREAM_SEED);

describe("trace-sampling model", () => {
  it("pins the stream: 40 traces, 284 spans, 3 errors and 4 slow", () => {
    expect(summarize(items, KEEP_ALL)).toMatchObject({
      traces: 40,
      kept: 40,
      keptSpans: 284,
      errors: 3,
      slow: 4,
    });
    expect(items.every((item) => /^[0-9a-f]{32}$/.test(item.traceId))).toBe(true);
  });

  it("keeps 4 traces at 10% at the head, and no error", () => {
    expect(summarize(items, HEAD)).toMatchObject({
      kept: 4,
      keptSpans: 29,
      keptErrors: 0,
      keptSlow: 1,
    });
  });

  it("keeps every error and slow trace at the tail, 7 traces in all", () => {
    expect(summarize(items, TAIL)).toMatchObject({
      kept: 7,
      keptSpans: 53,
      keptErrors: 3,
      keptSlow: 4,
    });
  });

  it("leaves partial traces only when children ignore the parent", () => {
    for (const item of items) {
      expect(isPartial(recorded(item, ROOT_SAMPLER, PARENT_CHILD))).toBe(false);
      const always = recorded(item, ROOT_SAMPLER, ALWAYS_CHILD);
      expect(isPartial(always)).toBe(!always[0]);
    }
  });

  it("gives a quiet endpoint 10% where a fixed 0.1% keeps 0.01 traces a second", () => {
    expect(fixedRate(ENDPOINTS, 0.001)).toEqual([1, 0.01]);
    expect(adaptiveProbabilities(ENDPOINTS, 1)).toEqual([0.001, 0.1]);
  });

  it("loops the same stream on the card", () => {
    expect(THUMBNAIL_SCENARIO.params).toBe(STREAM);
    expect(THUMBNAIL_SCENARIO.seed).toBe(STREAM_SEED);
  });
});
