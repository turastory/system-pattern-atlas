import { describe, expect, it } from "vitest";

import {
  gitflowGraph,
  outcomeOf,
  RELEASE_COMMANDS,
  result,
  trunkGraph,
  type SceneId,
} from "@/entities/pattern/catalog/gitflow/simulation";

describe("gitflow scenes", () => {
  it("draws the hotfix merge into develop only when it happened", () => {
    const intoDevelop = (run: "gitflow" | "gitflow-forgot") =>
      gitflowGraph(run).filter((s) => s.lane === "develop" && s.from === "hotfix");
    expect(intoDevelop("gitflow")).toHaveLength(1);
    expect(intoDevelop("gitflow")[0]?.conflict).toBe(true);
    expect(intoDevelop("gitflow-forgot")).toHaveLength(0);
    const release110 = gitflowGraph("gitflow-forgot").find((s) => s.tag === "1.1.0");
    expect(release110?.conflict).toBe(true);
  });

  it("merges as many times as the recorded run did", () => {
    for (const run of ["gitflow", "gitflow-forgot"] as const)
      expect(gitflowGraph(run).filter((s) => s.kind === "merge")).toHaveLength(
        result(run).commands.merge,
      );
    expect(trunkGraph().filter((s) => s.kind === "merge")).toHaveLength(
      result("trunk").commands.merge,
    );
    expect(trunkGraph().filter((s) => s.conflict)).toHaveLength(1);
  });

  it("counts 8 commands per release and ships the bug again only when the merge was forgotten", () => {
    expect(RELEASE_COMMANDS).toBe(8);
    expect(result("gitflow").tags["1.1.0"].probe.shipping).toBe(0);
    expect(result("gitflow-forgot").tags["1.1.0"].probe.shipping).toBe(3000);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["model", "release", "hotfix", "forgot", "trunk"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
