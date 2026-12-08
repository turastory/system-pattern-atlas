import { describe, expect, it } from "vitest";

import { gitflowGraph } from "@/entities/pattern/catalog/gitflow/simulation";
import { layout, shownAt } from "@/entities/pattern/catalog/gitflow/stage";

const laneY = (lane: string) =>
  ["main", "hotfix", "release", "develop", "feature"].indexOf(lane) * 10;

describe("gitflow stage", () => {
  it("places steps evenly and starts a merge at the source lane's last point", () => {
    const placed = layout(gitflowGraph("gitflow"), laneY, 0, 160);
    expect(placed[0]!.at).toEqual({ x: 0, y: 0 });
    expect(placed.at(-1)!.at.x).toBe(160);
    const featureCommit = placed[2]!;
    const intoDevelop = placed[3]!;
    expect(intoDevelop.from).toEqual(featureCommit.at);
    expect(featureCommit.from).toEqual({ x: featureCommit.at.x - 7, y: 30 });
  });

  it("reveals one step at a time and then all of them", () => {
    expect(shownAt(0, 17)).toBe(1);
    expect(shownAt(0.5, 17)).toBe(9);
    expect(shownAt(1, 17)).toBe(17);
  });
});
