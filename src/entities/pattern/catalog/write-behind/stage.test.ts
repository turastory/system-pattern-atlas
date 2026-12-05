import { describe, expect, it } from "vitest";

import { queuePath } from "@/entities/pattern/catalog/write-behind/stage";

describe("write-behind stage", () => {
  it("draws the queue as steps up to now and closes the area", () => {
    const points = [
      { at: 0, pending: 0 },
      { at: 10, pending: 2 },
      { at: 20, pending: 0 },
    ];
    const x = (at: number) => at * 2;
    expect(queuePath(points, 15, x, 100, 5)).toBe("M0 100V100H20V90H30V100Z");
    expect(queuePath(points, 25, x, 100, 5)).toBe("M0 100V100H20V90H40V100H50V100Z");
    expect(queuePath(points, -1, x, 100, 5)).toBe("");
  });
});
