import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";
import {
  naturalLagOf,
  outcomeOf,
  runOf,
  SCENE_CASES,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/read-your-writes/simulation";

describe("read your writes recorded cases", () => {
  it("records PostgreSQL 17 with r2 replaying 1.5 s late", () => {
    expect(RECORDED.image).toMatch(/^postgres:17\./);
    expect(RECORDED.version).toMatch(/^17\./);
    expect(RECORDED.rows.find((row) => row.step === "config")?.value).toBe("1500ms");
  });

  it("has every scene case, and r2 shows the write about 1.5 s after it", () => {
    for (const sceneCase of SCENE_CASES) {
      const run = runOf(RECORDED, sceneCase);
      expect(run.applyAt.r2, sceneCase).toBeGreaterThan(1_500);
      expect(run.applyAt.r2, sceneCase).toBeLessThan(1_600);
      expect(run.applyAt.r1, sceneCase).toBeLessThan(100);
    }
  });

  it("misses the own write on r2 and on r2 after the window, sees it otherwise", () => {
    expect(SCENE_CASES.map((sceneCase) => outcomeOf(runOf(RECORDED, sceneCase)))).toEqual([
      "saw-own-write",
      "missed-own-write",
      "missed-own-write",
      "saw-own-write",
      "saw-own-write",
    ]);
  });

  it("reads v0 on r2 until r2 applied the write", () => {
    const run = runOf(RECORDED, "replica");
    for (const read of run.reads) expect(read.fresh).toBe(read.at >= run.applyAt.r2 - 20);
    expect(run.reads.filter((read) => !read.fresh)).toHaveLength(5);
  });

  it("reads on the primary inside the window and on r2 after it", () => {
    const run = runOf(RECORDED, "window");
    expect(run.windowMs).toBe(1_000);
    expect(run.reads.map((read) => [read.node, read.value])).toEqual([
      ["primary", "v1"],
      ["primary", "v1"],
      ["r2", "v0"],
      ["r2", "v1"],
    ]);
  });

  it("waits for r2 with the token, or falls back to the primary after 300 ms", () => {
    const wait = runOf(RECORDED, "lsn-wait");
    expect(wait.token).toMatch(/^[0-9A-F]+\/[0-9A-F]+$/);
    expect(wait.check).toMatchObject({ caughtUp: true, timeoutMs: 3_000 });
    expect(wait.check!.to).toBeGreaterThanOrEqual(wait.applyAt.r2 - 20);
    expect(wait.reads).toEqual([expect.objectContaining({ node: "r2", value: "v1" })]);

    const fallback = runOf(RECORDED, "lsn-fallback");
    expect(fallback.check).toMatchObject({ caughtUp: false, timeoutMs: 300 });
    expect(fallback.check!.to - fallback.check!.from).toBeLessThanOrEqual(300);
    expect(fallback.reads).toEqual([expect.objectContaining({ node: "primary", value: "v1" })]);
  });

  it("shows the replica values and the latest read at a moment", () => {
    const run = runOf(RECORDED, "replica");
    const early = stateAt(run, 400);
    expect(early.values).toEqual({ primary: "v1", r1: "v1", r2: "v0" });
    expect(early.lastRead?.value).toBe("v0");
    expect(early.staleReads).toBe(2);
    expect(stateAt(run, 2_000).values.r2).toBe("v1");
    expect(stateAt(runOf(RECORDED, "lsn-wait"), 800).step).toBe("check");
  });

  it("missed 99 of 100 reads on r1 without injected delay", () => {
    expect(naturalLagOf(RECORDED)).toMatchObject({ stale: 99, iterations: 100 });
  });

  it("loops the replica and lsn-wait cases on the card", () => {
    expect(THUMBNAIL_SCENARIO.lanes).toEqual(["replica", "lsn-wait"]);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeGreaterThan(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
