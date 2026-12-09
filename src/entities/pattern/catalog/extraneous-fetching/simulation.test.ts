import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/extraneous-fetching/recordedRuns";
import { fetchRatio, gridState } from "@/entities/pattern/catalog/extraneous-fetching/simulation";

describe("extraneous-fetching measures", () => {
  it("reproduces Azure's ratio and the recorded runs' ratios", () => {
    // Azure's GetAllFieldsAsync: 80,503 bytes from the database, 19,855 bytes of JSON.
    expect(fetchRatio(80_503, 19_855).toFixed(2)).toBe("4.05");
    const { names, total } = RECORDED;
    expect(Math.round(fetchRatio(names.onClient.bytes, names.onClient.jsonBytes))).toBe(3095);
    expect(fetchRatio(names.inCategory.bytes, names.inCategory.jsonBytes).toFixed(2)).toBe("0.59");
    expect(fetchRatio(total.onClient.bytes, total.onClient.jsonBytes)).toBe(80_000);
    expect(() => fetchRatio(1, 0)).toThrow(RangeError);
  });

  it("fills the grid in order and keeps at most what is filled", () => {
    expect(gridState(100, 0.5, 1)).toEqual({ filled: 50, kept: 1 });
    expect(gridState(100, 0, 1)).toEqual({ filled: 0, kept: 0 });
    expect(gridState(100, 2, 1)).toEqual({ filled: 100, kept: 1 });
  });
});
