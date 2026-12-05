import { describe, expect, it } from "vitest";

import { SCENES, type NodeScene } from "@/entities/pattern/catalog/quorum/simulation";
import { isCoordinator, nodeTone, nodeX } from "@/entities/pattern/catalog/quorum/stage";

describe("quorum stage", () => {
  it("spreads nodes evenly and centres a single one", () => {
    expect([0, 1, 2].map((index) => nodeX(index, 3, 70, 282))).toEqual([70, 176, 282]);
    expect(nodeX(0, 1, 70, 282)).toBe(176);
  });

  it("colours stopped, cut and answering nodes", () => {
    const overlap = (SCENES.overlap as NodeScene).frames.at(-1)!;
    const [c1, c2, c3] = overlap.nodes;
    expect(nodeTone(c2!, overlap.request, true)).toBe("idle");
    expect(nodeTone(c1!, overlap.request, false)).toBe("on");
    expect(nodeTone(c1!, overlap.request, true)).toBe("probe");
    expect(isCoordinator(c3!, overlap.request)).toBe(true);
    const cut = (SCENES.serializable as NodeScene).frames[2]!;
    expect(nodeTone(cut.nodes[0]!, cut.request, true)).toBe("block");
  });
});
