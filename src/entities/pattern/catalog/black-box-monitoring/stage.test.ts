import { describe, expect, it } from "vitest";

import {
  between,
  PROBE,
  THUMBNAIL_SCENARIO,
  USERS,
} from "@/entities/pattern/catalog/black-box-monitoring/simulation";
import {
  axisX,
  count,
  s1,
  spans,
  THUMB,
} from "@/entities/pattern/catalog/black-box-monitoring/stage";

describe("black-box-monitoring stage", () => {
  it("keeps the thumbnail's rows equal to the recorded run", () => {
    const every2: number[] = [];
    for (let s = THUMB.fromS; s <= THUMB.toS; s += 2) every2.push(USERS.ok[s]!);
    expect([...THUMB.usersOk]).toEqual(every2);
    expect([...THUMB.probe]).toEqual(
      between(PROBE.public15, THUMB.fromS, THUMB.toS).map((p) => p.v),
    );
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
  });

  it("merges equal points into spans across dropped NaN points", () => {
    const points = [
      { s: 0, v: 1 },
      { s: 5, v: 1 },
      { s: 10, v: 0 },
      { s: 15, v: NaN },
      { s: 20, v: 0 },
    ];
    expect(spans(points, 25)).toEqual([
      { from: 0, to: 10, v: 1 },
      { from: 10, to: 25, v: 0 },
    ]);
  });

  it("formats labels and clamps the axis", () => {
    expect(s1(11.49)).toBe("11.5");
    expect(count(2397)).toBe("2,397");
    expect(axisX(5, 0, 10, 0, 100)).toBe(50);
    expect(axisX(20, 0, 10, 0, 100)).toBe(100);
  });
});
