import { describe, expect, it } from "vitest";

import { BROKEN, simulate, SLOW } from "@/entities/pattern/catalog/distributed-tracing/simulation";
import {
  hotSpanId,
  logShare,
  spanSoFar,
  waterfall,
} from "@/entities/pattern/catalog/distributed-tracing/stage";

describe("distributed-tracing stage", () => {
  it("lists spans depth first, each trace from its root", () => {
    const rows = waterfall(simulate(SLOW));
    expect(rows.map((row) => `${row.depth}:${row.span.name}`)).toEqual([
      "0:GET /checkout",
      "1:GET /orders",
      "2:inventory.reserve",
      "2:GET /payments",
      "3:card.authorize",
      "3:fraud.check",
    ]);
    const broken = waterfall(simulate(BROKEN));
    expect(broken[3]!.depth).toBe(0);
    expect(broken[3]!.span.traceId).toBe("t2");
  });

  it("grows a span with time and hides it before it starts", () => {
    const fraud = simulate(SLOW).find((span) => span.name === "fraud.check")!;
    expect(spanSoFar(fraud, 5)).toBeNull();
    expect(spanSoFar(fraud, 100)).toEqual({ from: 10.5, to: 100, tone: "on" });
    expect(spanSoFar(fraud, 999, "block")!.to).toBe(fraud.endMs);
  });

  it("marks the span with the most self time", () => {
    expect(hotSpanId(simulate(SLOW))).toBe("fraud");
    expect(hotSpanId(simulate(BROKEN))).toBe("orders");
  });

  it("maps cost per span onto a log axis", () => {
    expect(logShare(10, 10, 100_000)).toBe(0);
    expect(logShare(1000, 10, 100_000)).toBeCloseTo(0.5);
    expect(logShare(1e9, 10, 100_000)).toBe(1);
  });
});
