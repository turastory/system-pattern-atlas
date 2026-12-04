import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/clustered-index/simulation";
import { cellText, frameAt, pageLefts } from "@/entities/pattern/catalog/clustered-index/stage";

describe("clustered index stage", () => {
  it("centres pages", () => {
    expect(pageLefts(3, 50, 10, 100)).toEqual([15, 75, 135]);
  });

  it("steps through frames and holds the last one", () => {
    const trace = run("heap-range");
    expect(frameAt(trace, 0, 900).index).toBe(0);
    expect(frameAt(trace, 2_000, 900).index).toBe(2);
    expect(frameAt(trace, 3_600, 900)).toMatchObject({ index: 3, ended: true });
    expect(frameAt(trace, 3_599, 900).ended).toBe(false);
  });

  it("labels cells with the customer only where the scenario is about customers", () => {
    expect(cellText(run("secondary"), { id: 5, customer: "B" })).toBe("B5");
    expect(cellText(run("clustered-range"), { id: 5, customer: "B" })).toBe("5");
  });
});
