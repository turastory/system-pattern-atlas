import { describe, expect, it } from "vitest";

import {
  SCALE,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/horizontal-scaling/simulation";
import { count, oneDecimal, THUMB_RPS } from "@/entities/pattern/catalog/horizontal-scaling/stage";

describe("horizontal-scaling stage", () => {
  it("keeps the thumbnail's rates equal to the recorded scale-out", () => {
    expect([...THUMB_RPS]).toEqual(SCALE.map((run) => run.rps));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("formats labels", () => {
    expect(count(1327)).toBe("1,327");
    expect(oneDecimal(190.06)).toBe("190.1");
  });
});
