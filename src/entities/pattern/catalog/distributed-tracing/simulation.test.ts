import { describe, expect, it } from "vitest";

import {
  BATCH,
  batchRun,
  BROKEN,
  endMs,
  simulate,
  SLOW,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/distributed-tracing/simulation";
import {
  assemble,
  heaviestSpan,
  isComplete,
  resolvedLinks,
  selfTimeMs,
} from "@/snippets/distributed-tracing/trace";

describe("distributed-tracing model", () => {
  it("records one slow request as one complete trace of six spans, 312 ms long", () => {
    const spans = simulate(SLOW);
    const traces = assemble(spans);
    expect(spans).toHaveLength(6);
    expect(traces).toHaveLength(1);
    expect(isComplete(traces[0]!)).toBe(true);
    expect(endMs(spans)).toBe(312);
  });

  it("puts the time in fraud.check: 300 ms of self time, parents only a few ms", () => {
    const spans = simulate(SLOW);
    const [trace] = assemble(spans);
    expect(heaviestSpan(trace!).name).toBe("fraud.check");
    expect(selfTimeMs(trace!, heaviestSpan(trace!))).toBe(300);
    for (const id of ["gateway", "orders", "payments"])
      expect(
        selfTimeMs(
          trace!,
          spans.find((span) => span.spanId === id)!,
        ),
      ).toBeLessThan(5);
  });

  it("leaves fraud.check out of a fast request", () => {
    const spans = simulate({ ...SLOW, isSlow: false });
    expect(spans.map((span) => span.name)).not.toContain("fraud.check");
    expect(endMs(spans)).toBe(12);
  });

  it("splits the request into two traces when orders drops traceparent", () => {
    const traces = assemble(simulate(BROKEN));
    expect(traces.map((trace) => trace.traceId)).toEqual(["t1", "t2"]);
    expect(traces[1]!.roots.map((span) => span.service)).toEqual(["payments"]);
    expect(heaviestSpan(traces[0]!).spanId).toBe("orders");
  });

  it("links one batch consumer span to every producer span", () => {
    const spans = batchRun(BATCH);
    const consumer = spans.find((span) => span.links)!;
    expect(consumer.links).toHaveLength(3);
    expect(resolvedLinks(spans)).toBe(3);
    expect(assemble(spans)).toHaveLength(4);
    expect(Math.min(...spans.map((span) => span.startMs))).toBeGreaterThanOrEqual(0);
    expect(consumer.startMs).toBeGreaterThan(
      Math.max(...spans.filter((s) => !s.links).map((s) => s.endMs)),
    );
  });

  it("loops the slow request on the card", () => {
    expect(THUMBNAIL_SCENARIO.params).toBe(SLOW);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBe(312);
  });
});
