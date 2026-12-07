import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import { fileTone, jobTone, litCount } from "@/entities/pattern/catalog/abstract-factory/stage";

describe("abstract-factory stage", () => {
  it("lights nothing before the start and everything by the end", () => {
    expect(litCount(20, 0.1)).toBe(0);
    expect(litCount(20, 0.15)).toBe(1);
    expect(litCount(20, 0.8)).toBe(20);
  });

  it("colors jobs by outcome once lit", () => {
    expect(jobTone(true, true)).toBe("fail");
    expect(jobTone(false, true)).toBe("probe");
    expect(jobTone(true, false)).toBeUndefined();
  });

  it("colors concrete factories, other edits and new files apart", () => {
    const [cache, factory, endpoint] = RECORDED.change.factory.kind.slice(1, 4);
    expect(cache && fileTone(cache, true)).toBe("probe");
    expect(factory && fileTone(factory, true)).toBe("fail");
    expect(endpoint && fileTone(endpoint, true)).toBe("block");
  });
});
