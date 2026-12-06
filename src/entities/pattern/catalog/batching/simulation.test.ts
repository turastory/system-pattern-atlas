import { describe, expect, it } from "vitest";

import {
  LOAD_RUNS,
  loadRun,
  num,
  queries,
  recorded,
  REQUEST_SCENES,
  RUN,
} from "@/entities/pattern/catalog/batching/simulation";

describe("batching scenes", () => {
  it("loads 5000 rows faster with fewer statements and commits", () => {
    const { rowAutocommit, rowTx, multi, copy } = LOAD_RUNS;
    expect([rowAutocommit, rowTx, multi, copy].map((r) => r.statements)).toEqual([
      5000, 5002, 50, 1,
    ]);
    expect([rowAutocommit, rowTx, multi, copy].map((r) => r.commits)).toEqual([5000, 1, 50, 1]);
    expect(rowAutocommit.walSync).toBe(5000);
    expect(rowTx.walSync).toBe(16);
    expect(rowAutocommit.elapsedMs).toBeGreaterThan(rowTx.elapsedMs);
    expect(rowTx.elapsedMs).toBeGreaterThan(multi.elapsedMs);
    expect(multi.elapsedMs).toBeGreaterThan(copy.elapsedMs);
    for (const run of Object.values(LOAD_RUNS)) expect(num(run.run, "rows", "pg")).toBe(5000);
  });

  it("is dominated by round trips once they are longer", () => {
    const rtt = [RUN.rttRowAutocommit, RUN.rttRowTx, RUN.rttMulti, RUN.rttCopy];
    for (const run of rtt) {
      const ms = num(run, "rtt_p50_ms");
      expect(ms).toBeGreaterThan(3);
      expect(ms).toBeLessThan(5.1);
    }
    expect(loadRun("rowAutocommit", RUN.rttRowAutocommit).elapsedMs / 1000).toBeCloseTo(24.5, 1);
    expect(loadRun("rowTx", RUN.rttRowTx).elapsedMs / 1000).toBeCloseTo(21.2, 1);
  });

  it("fails a whole statement or COPY on one bad row", () => {
    expect(num(RUN.multiError, "rows", "pg")).toBe(4900);
    expect(num(RUN.copyError, "rows", "pg")).toBe(0);
    expect(num(RUN.copyIgnore, "rows", "pg")).toBe(4999);
    expect(recorded(RUN.copyIgnore, "errors").note).toContain("1 row was skipped");
  });

  it("gathers loads of one frame, and needs a window for separate ones", () => {
    expect(num(RUN.n1Single, "queries")).toBe(100);
    expect(num(RUN.n1Batch, "queries")).toBe(1);
    expect(num(RUN.window0, "queries")).toBe(1000);
    expect(num(RUN.window2, "queries")).toBe(316);
    expect(num(RUN.window10, "queries")).toBe(87);
    expect(num(RUN.sparse10, "mean_batch")).toBe(1);
    // One connection: a query goes out when the one before it has answered.
    const qs = queries(RUN.windowOff);
    for (let i = 1; i < qs.length; i++) expect(qs[i]!.start).toBeGreaterThanOrEqual(qs[i - 1]!.to);
  });

  it("cuts request lanes at the scene's axis", () => {
    for (const scene of Object.values(REQUEST_SCENES))
      for (const lane of scene.lanes) {
        expect(lane.queries.length).toBeGreaterThan(0);
        expect(lane.queries.every((q) => q.start < scene.endMs)).toBe(true);
      }
    expect(REQUEST_SCENES.nPlusOne.endMs).toBeGreaterThan(num(RUN.n1Single, "elapsed_ms"));
  });
});
