import { describe, expect, it } from "vitest";

import { LOCK_RUNS } from "@/entities/pattern/catalog/distributed-lock/simulation";
import {
  laneYs,
  shownSpan,
  spanLabel,
  spanTone,
  timeX,
} from "@/entities/pattern/catalog/distributed-lock/stage";

describe("distributed-lock stage", () => {
  it("maps run time onto the axis and clamps outside it", () => {
    expect(timeX(1000, 0, 60, 340)).toBe(60);
    expect(timeX(1000, 1000, 60, 340)).toBe(340);
    expect(timeX(1000, 2000, 60, 340)).toBe(340);
    expect(spanLabel(LOCK_RUNS.lua)).toBe((LOCK_RUNS.lua.endMs / 1000).toFixed(1));
  });

  it("spaces lanes evenly and grows spans with the run", () => {
    expect(laneYs(3, 50, 150)).toEqual([50, 100, 150]);
    const span = { lane: "A", from: 100, to: 500, kind: "hold" } as const;
    expect(shownSpan(span, 50)).toBeUndefined();
    expect(shownSpan(span, 300)).toMatchObject({ from: 100, to: 300 });
  });

  it("colours holds blue, stops amber, dead parts and stale keys red", () => {
    expect(spanTone({ lane: "A", from: 0, to: 1, kind: "hold" })).toBe("probe");
    expect(spanTone({ lane: "A", from: 0, to: 1, kind: "stopped" })).toBe("block");
    expect(spanTone({ lane: "A", from: 0, to: 1, kind: "down" })).toBe("fail");
    expect(spanTone({ lane: "redis", from: 0, to: 1, kind: "key", stale: true })).toBe("fail");
    expect(spanTone({ lane: "redis", from: 0, to: 1, kind: "key" })).toBe("on");
  });
});
