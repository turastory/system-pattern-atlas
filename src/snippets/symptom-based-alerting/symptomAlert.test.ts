import { describe, expect, it } from "vitest";

import {
  errorRatio,
  firingIntervals,
  isBad,
  route,
} from "@/snippets/symptom-based-alerting/symptomAlert";

describe("symptom-based alerting", () => {
  it("counts 5xx and no response against the user", () => {
    expect(["200", "404", "500", "503", "000"].map(isBad)).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(errorRatio({ "200": 100 }, { "200": 800, "500": 300 })).toBe(0.3);
    expect(errorRatio({ "200": 5 }, { "200": 5 })).toBe(0);
  });

  it("fires only after the condition held for `for`, and stops at the first false evaluation", () => {
    const evaluations = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => ({
      t,
      isTrue: t >= 2 && t !== 7,
    }));
    expect(firingIntervals(evaluations, 3)).toEqual([[5, 7]]);
    // A blip shorter than `for` never fires.
    expect(
      firingIntervals(
        [0, 1, 2].map((t) => ({ t, isTrue: t === 1 })),
        2,
      ),
    ).toEqual([]);
  });

  it("pages on symptoms and on imminent causes only", () => {
    expect(route({ name: "UserErrorRatioHigh", measures: "symptom" })).toBe("page");
    expect(route({ name: "InstanceCPUHigh", measures: "cause" })).toBe("ticket");
    expect(route({ name: "AppRedundancyLost", measures: "cause", isImminent: true })).toBe("page");
  });
});
