import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/improper-instantiation/simulation";
import {
  cellXY,
  filledCells,
  grouped,
  nsLabel,
} from "@/entities/pattern/catalog/improper-instantiation/stage";

describe("improper-instantiation stage", () => {
  it("lays out cells and labels", () => {
    expect(cellXY(0, 25, 11, 2.4)).toEqual({ x: 0, y: 0 });
    expect(cellXY(26, 25, 10, 2)).toEqual({ x: 12, y: 12 });
    expect(filledCells(100, 0.5)).toBe(50);
    expect(filledCells(100, 2)).toBe(100);
    expect(nsLabel(RECORDED.bench.tlsPerRequest.ns)).toBe("1.52 ms");
    expect(nsLabel(RECORDED.bench.httpShared.ns)).toBe("51 µs");
    expect(grouped(3000)).toBe("3,000");
  });

  it("keeps the thumbnail's numbers equal to the recorded runs", () => {
    expect(RECORDED.sequential.perRequest.accepted).toBe(1000);
    expect(RECORDED.sequential.shared.accepted).toBe(1);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });
});
