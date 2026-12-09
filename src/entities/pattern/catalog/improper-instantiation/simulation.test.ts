import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";
import {
  acceptedRange,
  counters,
  GRID,
  gridCells,
} from "@/entities/pattern/catalog/improper-instantiation/simulation";

describe("improper-instantiation scenes", () => {
  it("ends every grid run on its recorded counters", () => {
    for (const run of ["perRequest", "perRequestClosed", "shared"] as const) {
      const r = RECORDED.sequential[run];
      expect(counters(run, 1)).toEqual({
        requests: r.requests,
        accepted: r.accepted,
        open: r.openAfter,
        goroutines: r.goroutinesAdded,
        timeWait: r.clientTimeWait,
      });
      expect(counters(run, 0).accepted).toBe(0);
    }
  });

  it("fills one cell per 10 requests: new, closed or reused", () => {
    expect(gridCells("perRequest", 1).every((c) => c === "new")).toBe(true);
    expect(gridCells("perRequestClosed", 1).every((c) => c === "closed")).toBe(true);
    const shared = gridCells("shared", 1);
    expect(shared[0]).toBe("new");
    expect(shared.slice(1).every((c) => c === "reused")).toBe(true);
    expect(gridCells("shared", 0.5).filter((c) => c === "pending")).toHaveLength(GRID.cells / 2);
  });

  it("grows the counters with the cells", () => {
    expect(counters("perRequest", 0.25)).toMatchObject({ requests: 250, accepted: 250 });
    expect(counters("shared", 0.25)).toMatchObject({ requests: 250, accepted: 1, open: 1 });
  });

  it("reports the spread of the five concurrent runs", () => {
    expect(acceptedRange("default")).toEqual([121, 262]);
    expect(acceptedRange("tuned")).toEqual([50, 61]);
  });
});
