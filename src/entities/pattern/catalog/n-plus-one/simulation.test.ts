import { describe, expect, it } from "vitest";

import {
  LANE_SCENES,
  MANY,
  num,
  queries,
  recorded,
  RTT_BARS,
  RUN,
  STATEMENTS,
} from "@/entities/pattern/catalog/n-plus-one/simulation";

describe("n-plus-one scenes", () => {
  it("sends 1 + N queries with lazy loading, one with a JOIN and two with IN", () => {
    expect(num(RUN.lazy10, "queries")).toBe(11);
    expect(num(RUN.lazy100, "queries")).toBe(101);
    expect(num(RUN.join100, "queries")).toBe(1);
    expect(num(RUN.preload100, "queries")).toBe(2);
    expect(num(RUN.lazy100, "elapsed_ms")).toBeGreaterThan(10 * num(RUN.join100, "elapsed_ms"));
  });

  it("grows with the page size once round trips are longer", () => {
    for (const bar of RTT_BARS) expect(bar.queries).toBe(bar.posts + 1);
    const [ten, hundred, fiveHundred] = RTT_BARS;
    expect(hundred!.elapsedMs / ten!.elapsedMs).toBeGreaterThan(6);
    expect(fiveHundred!.elapsedMs / hundred!.elapsedMs).toBeGreaterThan(4);
    expect(num(RUN.rttLazy100, "rtt_p50_ms")).toBeGreaterThan(3);
  });

  it("runs one query at a time on the connection", () => {
    const qs = queries(RUN.rttLazy100);
    expect(qs).toHaveLength(101);
    for (let i = 1; i < qs.length; i++)
      expect(qs[i]!.start).toBeGreaterThanOrEqual(qs[i - 1]!.to - 0.1);
  });

  it("shows the per-post query as one pg_stat_statements entry with calls 100", () => {
    expect(STATEMENTS.map((s) => s.calls)).toEqual([100, 1]);
    expect(STATEMENTS[0]!.meanExecMs).toBeLessThan(0.1);
    expect(recorded(RUN.lazy10, "settings").value).toContain(
      "shared_preload_libraries=pg_stat_statements",
    );
  });

  it("repeats the parent's columns on every row of a has-many JOIN", () => {
    expect(MANY.join.rows).toBe(2000);
    expect(MANY.preload.rows).toBe(2020);
    expect(MANY.join.bytes).toBeGreaterThan(10 * MANY.preload.bytes);
    for (const scene of Object.values(LANE_SCENES))
      for (const lane of scene.lanes) expect(lane.queries.length).toBeGreaterThan(0);
  });
});
