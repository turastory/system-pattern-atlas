import { describe, expect, it } from "vitest";

import {
  fillPercent,
  run,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/clustered-index/simulation";

const reads = (scenario: Parameters<typeof run>[0]) =>
  run(scenario).frames.map((frame) => {
    const read = frame.caption.kind === "read" ? frame.caption : undefined;
    return read ? `${read.structure}:${read.page}` : "";
  });

describe("clustered index simulation", () => {
  it("reads three scattered heap pages for an id range in a heap", () => {
    expect(reads("heap-range")).toEqual(["pk-index:0", "heap:0", "heap:2", "heap:1"]);
    expect(run("heap-range").frames.at(-1)?.reads).toBe(4);
  });

  it("reads the root and one leaf for the same range in a clustered index", () => {
    expect(reads("clustered-range")).toEqual(["primary-root:0", "primary-leaf:1"]);
    expect(run("clustered-range").frames.at(-1)?.data[1]?.marked).toEqual([5, 6, 7]);
  });

  it("looks each of customer B's rows up again from the PRIMARY root", () => {
    expect(reads("secondary")).toEqual([
      "secondary:0",
      "primary-root:0",
      "primary-leaf:0",
      "primary-root:0",
      "primary-leaf:1",
      "primary-root:0",
      "primary-leaf:1",
      "primary-root:0",
      "primary-leaf:2",
    ]);
  });

  it("splits leaves for scrambled ids and ends with four leaves 75% full", () => {
    const trace = run("insert");
    expect(trace.frames).toHaveLength(12);
    const last = trace.frames.at(-1)!;
    expect(last.data.map((view) => view.rows.map((row) => row.id))).toEqual([
      [1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10],
      [11, 12],
    ]);
    expect(fillPercent(last)).toBe(75);
    expect(
      trace.frames.filter((frame) => frame.caption.kind === "insert" && frame.caption.split),
    ).toHaveLength(3);
  });

  it("gathers customer B on one heap page after CLUSTER and spreads it again with new rows", () => {
    expect(run("cluster").frames.map((frame) => frame.customerPages)).toEqual([
      [0, 2],
      [1],
      [1, 3],
    ]);
  });

  it("loops the thumbnail over the heap's four reads", () => {
    expect(THUMBNAIL_SCENARIO.frames).toBe(run("heap-range").frames.length);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeGreaterThan(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
