import { describe, expect, it } from "vitest";

import {
  LIMIT,
  NOLIMIT,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/resource-requests-limits/simulation";
import {
  count,
  heldMiB,
  latencyY,
  seconds,
  THUMB,
  timeX,
} from "@/entities/pattern/catalog/resource-requests-limits/stage";

const every = <T>(values: readonly T[]) => values.filter((_, i) => i % THUMB.every === 0);

describe("resource-requests-limits stage", () => {
  it("keeps the thumbnail's dots equal to the recorded runs", () => {
    expect(THUMB.nolimit.sent).toEqual(every(NOLIMIT.sent));
    expect(THUMB.nolimit.latency).toEqual(every(NOLIMIT.latency));
    expect(THUMB.limit.sent).toEqual(every(LIMIT.sent));
    expect(THUMB.limit.latency).toEqual(every(LIMIT.latency));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_400);
  });

  it("replays the memory program and formats labels", () => {
    expect(heldMiB(0)).toBe(8);
    expect(heldMiB(1_000)).toBe(40);
    expect(heldMiB(60_000)).toBe(96);
    expect(heldMiB(-1)).toBe(0);
    expect(count(1234)).toBe("1,234");
    expect(seconds(1234)).toBe("1.2");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(latencyY(10, 40)).toBe(0);
    expect(latencyY(100, 40)).toBeCloseTo(20);
    expect(latencyY(5_000, 40)).toBe(40);
  });
});
