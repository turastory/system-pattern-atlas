import { describe, expect, it } from "vitest";

import { SCENES } from "@/entities/pattern/catalog/cap-theorem/simulation";
import {
  opText,
  outcomeTone,
  rowStarts,
  tickEdge,
  tickX,
} from "@/entities/pattern/catalog/cap-theorem/stage";

describe("cap-theorem stage helpers", () => {
  it("puts ticks in the middle of equal slots", () => {
    expect(tickX(0, 10, 0, 100)).toBe(5);
    expect(tickX(9, 10, 0, 100)).toBe(95);
    expect(tickEdge(2, 10, 0, 100)).toBe(20);
  });

  it("labels and colours requests by what happened", () => {
    expect(SCENES.cp.ops.slice(2, 5).map(opText)).toEqual(["+1", "×", "×"]);
    expect(SCENES.lww.ops.slice(3, 4).map(opText)).toEqual(["=1"]);
    expect((["ok", "unanswered", "stale"] as const).map(outcomeTone)).toEqual([
      "on",
      "block",
      "fail",
    ]);
  });

  it("lays texts out left to right without overlap", () => {
    const [a, b] = rowStarts(["abcd", "ef"], 10, 8, 10);
    expect(a).toBe(10);
    expect(b).toBe(10 + 24 + 8);
  });
});
