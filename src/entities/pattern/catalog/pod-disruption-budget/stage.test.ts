import { describe, expect, it } from "vitest";

import {
  MAX1,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/pod-disruption-budget/simulation";
import {
  count,
  seconds,
  THUMB,
  timeX,
} from "@/entities/pattern/catalog/pod-disruption-budget/stage";

describe("pod-disruption-budget stage", () => {
  it("keeps the thumbnail's Pods equal to the recorded run", () => {
    const n = THUMB.readyAgent.length;
    expect(THUMB.readyAgent).toEqual(MAX1.readyAgent.slice(0, n));
    expect(THUMB.readyServer).toEqual(MAX1.readyServer.slice(0, n));
    expect(THUMB.unready).toEqual(MAX1.unready.slice(0, n));
    expect(THUMB.terminating).toEqual(MAX1.terminating.slice(0, n));
    expect(THUMB.drainMs).toBe(MAX1.actionMs);
    expect(THUMB.refused).toEqual(MAX1.drain!.refused);
    // The drain ends inside the thumbnail's 20 s, with three Pods Ready on the other node.
    expect(MAX1.actionMs + MAX1.drain!.tookMs).toBeLessThan(n * THUMB.bucketMs);
    expect(THUMB.readyServer.at(-1)).toBe(3);
    expect(Math.min(...THUMB.readyAgent.map((a, i) => a + THUMB.readyServer[i]!))).toBe(2);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_400);
  });

  it("formats labels and places times", () => {
    expect(count(4816)).toBe("4,816");
    expect(seconds(16825.2)).toBe("16.8");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
  });
});
