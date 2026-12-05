import { describe, expect, it } from "vitest";

import {
  isFaded,
  memberX,
  outcomeTone,
  roleTone,
  timeoutBand,
  timeX,
} from "@/entities/pattern/catalog/raft/stage";

describe("raft stage", () => {
  it("spreads members evenly", () => {
    expect([0, 1, 2].map((index) => memberX(index, 3, 70, 282))).toEqual([70, 176, 282]);
    expect(memberX(3, 4, 48, 304)).toBe(304);
    expect(memberX(0, 1, 0, 100)).toBe(50);
  });

  it("colours roles and fades members that are not up", () => {
    expect(roleTone("leader")).toBe("probe");
    expect(roleTone("candidate")).toBe("block");
    expect(roleTone("follower")).toBe("on");
    expect(isFaded({ id: "e2", state: "down", role: "none" })).toBe(true);
    expect(isFaded({ id: "e1", state: "up", role: "follower" })).toBe(false);
    expect(outcomeTone("conflict")).toBe("block");
    expect(outcomeTone("replicate")).toBe("probe");
  });

  it("maps times onto the axis and draws the timeout band", () => {
    expect(timeoutBand(1000)).toEqual([1000, 2000]);
    expect(timeX(3000, 6000, 64, 340)).toBe(202);
    expect(timeX(9000, 6000, 64, 340)).toBe(340);
  });
});
