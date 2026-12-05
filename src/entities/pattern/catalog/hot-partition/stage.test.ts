import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  simulate,
  TRAVEL_MS,
} from "@/entities/pattern/catalog/hot-partition/simulation";
import { partitionTone, writeMarks } from "@/entities/pattern/catalog/hot-partition/stage";

describe("hot partition stage", () => {
  it("shows throttled writes and one in three of the others, blue for the hot key", () => {
    const run = simulate(BASE_PARAMS);
    const marks = writeMarks(run, 2000);
    expect(marks.length).toBeGreaterThan(0);
    expect(
      marks.every((mark) => (mark.isThrottled || mark.id % 3 === 0) && mark.t >= 0 && mark.t < 1),
    ).toBe(true);
    const hot = marks.find((mark) => run.writes[mark.id]?.isHot && mark.t <= 0.75);
    expect(hot?.tone).toBe("probe");
  });

  it("turns a throttled write red near the partition", () => {
    const run = simulate(BASE_PARAMS);
    const refused = run.writes.find((write) => write.isThrottled);
    if (!refused) throw new Error("no throttled write");
    const near = writeMarks(run, refused.sentAt + TRAVEL_MS * 0.9).find((m) => m.id === refused.id);
    expect(near?.tone).toBe("fail");
  });

  it("colours a throttling partition red", () => {
    expect(partitionTone({ received: 150, throttled: 50 })).toBe("fail");
    expect(partitionTone({ received: 50, throttled: 0 })).toBeUndefined();
  });
});
