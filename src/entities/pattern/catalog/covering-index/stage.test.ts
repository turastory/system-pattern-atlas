import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/covering-index/simulation";
import { pageLefts, readAt } from "@/entities/pattern/catalog/covering-index/stage";

describe("covering index stage", () => {
  it("centres pages", () => {
    expect(pageLefts(3, 56, 10, 176)).toEqual([82, 148, 214]);
  });

  it("steps through reads and holds the last one", () => {
    const trace = run("covering");
    expect(readAt(trace, 0, 800).read.structure).toBe("root");
    expect(readAt(trace, 900, 800)).toMatchObject({ index: 1, ended: false });
    expect(readAt(trace, 1_600, 800)).toMatchObject({ index: 1, ended: true });
  });
});
