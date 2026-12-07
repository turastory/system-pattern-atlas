import { describe, expect, it } from "vitest";

import { legsOf } from "@/entities/pattern/catalog/microservices/simulation";
import { legMomentAt, legTone } from "@/entities/pattern/catalog/microservices/stage";

describe("microservices stage", () => {
  it("plays legs one after another and ends with none in flight", () => {
    expect(legMomentAt(4, 100, 0)).toEqual({ done: 0, current: { index: 0, t: 0 } });
    expect(legMomentAt(4, 100, 250)).toEqual({ done: 2, current: { index: 2, t: 0.5 } });
    expect(legMomentAt(4, 100, 400)).toEqual({ done: 4, current: null });
  });

  it("colours the declined reply and the release", () => {
    expect(legsOf(5, { compensate: true }).map(legTone)).toEqual([
      "on",
      "on",
      "on",
      "fail",
      "block",
      "on",
    ]);
  });
});
