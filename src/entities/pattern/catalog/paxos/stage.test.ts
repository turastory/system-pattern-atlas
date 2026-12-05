import { describe, expect, it } from "vitest";

import { SCENES, type NodeScene } from "@/entities/pattern/catalog/paxos/simulation";
import {
  acceptorX,
  answerFrom,
  answerTone,
  outcomeTone,
  proposerX,
} from "@/entities/pattern/catalog/paxos/stage";

describe("paxos stage", () => {
  it("places acceptors evenly and proposers either side of the centre", () => {
    expect([0, 1, 2].map((index) => acceptorX(index, 70, 282))).toEqual([70, 176, 282]);
    expect(proposerX("P1", 2, 176, 170)).toBe(91);
    expect(proposerX("P2", 2, 176, 170)).toBe(261);
    expect(proposerX("P1", 1, 176, 170)).toBe(176);
  });

  it("colours answers by kind", () => {
    const oneDown = (SCENES.oneDown as NodeScene).frames[1]!;
    expect(answerFrom(oneDown, "a3")).toBe("none");
    expect(answerTone("none")).toBe("idle");
    expect(answerTone("refused")).toBe("fail");
    expect(answerTone("accepted")).toBe("probe");
    expect(outcomeTone("broken")).toBe("fail");
  });
});
