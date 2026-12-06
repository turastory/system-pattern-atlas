import { describe, expect, it } from "vitest";

import { CPU, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/use-method/simulation";
import { axisX, mib, path, pct, THUMB } from "@/entities/pattern/catalog/use-method/stage";

describe("use-method stage", () => {
  it("keeps the thumbnail's bars equal to the recorded runs", () => {
    const first20 = (samples: readonly { value: number }[]) =>
      samples.slice(0, 20).map((s) => s.value);
    expect([...THUMB.steady]).toEqual(first20(CPU["us/cpu-steady"].per100ms));
    expect([...THUMB.burst]).toEqual(first20(CPU["us/cpu-burst"].per100ms));
    expect([...THUMB.burstThrottled]).toEqual(first20(CPU["us/cpu-burst"].throttled100ms));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(5_800);
  });

  it("formats labels and places values", () => {
    expect(pct(0.3966)).toBe("39.7%");
    expect(mib(67108864)).toBe("64MiB");
    expect(axisX(0.5, 0, 1, 0, 100)).toBe(50);
    expect(
      path([
        [0, 1],
        [2, 3],
      ]),
    ).toBe("M0.0,1.0L2.0,3.0");
  });
});
