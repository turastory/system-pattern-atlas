import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/pacelc/simulation";
import {
  along,
  clampCenter,
  rowStarts,
  sceneNumbers,
  timeX,
} from "@/entities/pattern/catalog/pacelc/stage";

describe("pacelc stage helpers", () => {
  it("maps run time onto the window and clamps outside it", () => {
    expect(timeX(0, 400, 0, 100)).toBe(0);
    expect(timeX(200, 400, 0, 100)).toBe(50);
    expect(timeX(900, 400, 0, 100)).toBe(100);
  });

  it("walks along a replication line", () => {
    expect(along(0, 0, 10, 20, 0.5)).toEqual([5, 10]);
    expect(along(0, 0, 10, 20, 2)).toEqual([10, 20]);
  });

  it("keeps labels inside and in a row", () => {
    expect(clampCenter(2, 10, 0, 100)).toBe(5);
    expect(rowStarts(["ab", "c"], 0, 4, 10)).toEqual([0, 16]);
  });

  it("reads each scene's counters from its run", () => {
    expect(sceneNumbers(SCENES.replicate)).toMatchObject({ writeMs: 2, lagMs: [15, 60] });
    expect(sceneNumbers(SCENES.asyncNearest)).toMatchObject({ readMs: 2, stale: 2, reads: 4 });
    expect(sceneNumbers(SCENES.syncAllNearest)).toMatchObject({ writeMs: 122, stale: 0 });
  });
});
