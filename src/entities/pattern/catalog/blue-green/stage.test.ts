import { describe, expect, it } from "vitest";

import { SWITCH, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/blue-green/simulation";
import { count, seconds, THUMB_SWITCH, timeX } from "@/entities/pattern/catalog/blue-green/stage";

describe("blue-green stage", () => {
  it("keeps the thumbnail's switch equal to the recorded run", () => {
    expect(THUMB_SWITCH.switchMs).toBe(Math.round(SWITCH.switchMs));
    expect(THUMB_SWITCH.errors).toBe(SWITCH.errors);
    expect(THUMB_SWITCH.endMs).toBe(SWITCH.blue.length * 250);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("formats labels and places times", () => {
    expect(count(2000)).toBe("2,000");
    expect(seconds(3890.6)).toBe("3.9");
    expect(timeX(10_000, 5_000, 0, 100)).toBe(50);
    expect(timeX(10_000, 20_000, 0, 100)).toBe(100);
  });
});
