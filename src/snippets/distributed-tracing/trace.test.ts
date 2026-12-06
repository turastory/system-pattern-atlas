import { describe, expect, it } from "vitest";

import {
  assemble,
  heaviestSpan,
  isComplete,
  resolvedLinks,
  selfTimeMs,
  traceDurationMs,
  type Span,
} from "@/snippets/distributed-tracing/trace";

// gateway -> orders -> payments, with payments' fraud.check taking 300 ms.
const slow: Span[] = [
  { traceId: "t1", spanId: "g", service: "gateway", name: "GET /checkout", startMs: 0, endMs: 312 },
  {
    traceId: "t1",
    spanId: "o",
    parentId: "g",
    service: "orders",
    name: "GET /orders",
    startMs: 2,
    endMs: 311,
  },
  {
    traceId: "t1",
    spanId: "p",
    parentId: "o",
    service: "payments",
    name: "GET /payments",
    startMs: 6,
    endMs: 310,
  },
  {
    traceId: "t1",
    spanId: "f",
    parentId: "p",
    service: "payments",
    name: "fraud.check",
    startMs: 10,
    endMs: 310,
  },
];

describe("trace assembly", () => {
  it("puts one request's spans in one complete trace", () => {
    const [trace] = assemble(slow);
    expect(trace!.roots.map((span) => span.service)).toEqual(["gateway"]);
    expect(isComplete(trace!)).toBe(true);
    expect(traceDurationMs(trace!)).toBe(312);
  });

  it("finds the span where the time went by self time, not duration", () => {
    const [trace] = assemble(slow);
    expect(heaviestSpan(trace!).name).toBe("fraud.check");
    // orders lasts 309 ms but only waits on payments for 304 of them.
    expect(selfTimeMs(trace!, slow[1]!)).toBe(5);
  });

  it("splits a request in two when a hop drops the context", () => {
    // payments got no traceparent, so it started trace t2 with its own root span.
    const broken = slow.map((span) =>
      span.service === "payments"
        ? { ...span, traceId: "t2", parentId: span.spanId === "p" ? undefined : span.parentId }
        : span,
    );
    const traces = assemble(broken);
    expect(traces).toHaveLength(2);
    expect(traces.every(isComplete)).toBe(true);
    // From the gateway's trace, the time sits in orders, which only waited.
    expect(heaviestSpan(traces[0]!).service).toBe("orders");
  });

  it("marks spans whose parent never arrived as orphans", () => {
    // gateway was not sampled; orders sampled anyway.
    const traces = assemble(slow.slice(1));
    expect(traces[0]!.roots).toHaveLength(0);
    expect(traces[0]!.orphans.map((span) => span.spanId)).toEqual(["o"]);
    expect(isComplete(traces[0]!)).toBe(false);
  });

  it("counts links that reach an exported producer span", () => {
    const batch: Span = {
      traceId: "t9",
      spanId: "b",
      service: "worker",
      name: "process batch",
      startMs: 400,
      endMs: 420,
      links: ["o", "missing"],
    };
    expect(resolvedLinks([...slow, batch])).toBe(1);
  });
});
