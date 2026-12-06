import { describe, expect, it } from "vitest";

import { THUMBNAIL_SCENARIO, USERS } from "@/entities/pattern/catalog/cardinality/simulation";
import { count, logX, mb, ms, msOf, THUMB } from "@/entities/pattern/catalog/cardinality/stage";

describe("cardinality stage", () => {
  it("keeps the thumbnail's bars equal to the recorded runs", () => {
    expect([...THUMB.users]).toEqual(USERS.map((u) => u.n));
    expect([...THUMB.headSeries]).toEqual(USERS.map((u) => u.headSeries));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_600);
  });

  it("formats labels and places values", () => {
    expect(count(100618)).toBe("100,618");
    expect(mb(336_592_896)).toBe("337MB");
    expect(ms(0.06)).toBe("0.06ms");
    expect(ms(12.93)).toBe("12.9ms");
    expect(ms(107.19)).toBe("107ms");
    expect(msOf(0.4142)).toBe("414ms");
    expect(logX(1_000, 10, 100_000, 0, 100)).toBe(50);
  });
});
