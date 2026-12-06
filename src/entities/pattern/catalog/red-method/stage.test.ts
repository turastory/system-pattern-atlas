import { describe, expect, it } from "vitest";

import { SERIES, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/red-method/simulation";
import { axisX, ms, path, pct, THUMB } from "@/entities/pattern/catalog/red-method/stage";

const every4s = (samples: readonly { ms: number; value: number }[]) =>
  samples.filter((s) => s.ms >= THUMB.fromMs && s.ms % THUMB.stepMs === 0).map((s) => s.value);

describe("red-method stage", () => {
  it("keeps the thumbnail's lines equal to the recorded run", () => {
    expect([...THUMB.items]).toEqual(every4s(SERIES.p99["/api/items"]));
    expect([...THUMB.search]).toEqual(every4s(SERIES.p99["/api/search"]));
    expect([...THUMB.cart]).toEqual(every4s(SERIES.p99["/api/cart"]));
    expect([...THUMB.cpu]).toEqual(every4s(SERIES.cpu));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("formats labels and places values", () => {
    expect(ms(0.3504)).toBe("350ms");
    expect(pct(0.0519)).toBe("5.2%");
    expect(axisX(0.5, 0, 1, 0, 100)).toBe(50);
    expect(axisX(2, 0, 1, 0, 100)).toBe(100);
    expect(
      path([
        [0, 1],
        [2, 3],
      ]),
    ).toBe("M0.0,1.0L2.0,3.0");
  });
});
