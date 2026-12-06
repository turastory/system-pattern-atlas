import { describe, expect, it } from "vitest";

import {
  byTraceId,
  groupBy,
  nearestRank,
  type Span,
  whereTimeWent,
} from "@/snippets/three-pillars/signals";

const span = (over: Partial<Span> & Pick<Span, "name" | "spanId">): Span => ({
  service: "shop",
  traceId: "t1",
  parentId: "",
  startMs: 0,
  endMs: 0,
  isError: false,
  ...over,
});

describe("three-pillars signals", () => {
  it("takes nearest-rank quantiles", () => {
    const values = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(nearestRank(values, 0.99)).toBe(99);
    expect(nearestRank(values, 0.5)).toBe(50);
    expect(nearestRank([], 0.5)).toBeNaN();
  });

  it("shows where a trace's time went", () => {
    const spans = [
      span({ name: "GET /order", spanId: "a", startMs: 0, endMs: 402, isError: true }),
      span({ name: "GET inventory /stock", spanId: "b", parentId: "a", startMs: 1, endMs: 401 }),
      span({
        name: "GET /stock",
        service: "inventory",
        spanId: "c",
        parentId: "b",
        startMs: 2,
        endMs: 400,
      }),
      span({
        name: "db.query",
        service: "inventory",
        spanId: "d",
        parentId: "c",
        startMs: 3,
        endMs: 399,
      }),
    ];
    const tree = whereTimeWent(spans);
    expect(tree.map((s) => [s.name, s.depth])).toEqual([
      ["GET /order", 0],
      ["GET inventory /stock", 1],
      ["GET /stock", 2],
      ["db.query", 3],
    ]);
    expect(tree.map((s) => s.selfMs)).toEqual([2, 2, 2, 396]);
  });

  it("finds a trace's logs and spans by trace_id", () => {
    const logs = [{ trace_id: "t1" }, { trace_id: "t2" }];
    const found = byTraceId(logs, [span({ name: "x", spanId: "a" })], "t1");
    expect(found.logs).toHaveLength(1);
    expect(found.spans).toHaveLength(1);
  });

  it("groups wide lines by any field after the fact", () => {
    const lines = [
      { warehouse: "w3", status: 504, duration_ms: 400 },
      { warehouse: "w3", status: 200, duration_ms: 300 },
      { warehouse: "w1", status: 200, duration_ms: 10 },
    ];
    expect(groupBy(lines, "warehouse")).toEqual([
      { key: "w1", count: 1, errors: 0, p99Ms: 10 },
      { key: "w3", count: 2, errors: 1, p99Ms: 400 },
    ]);
  });
});
