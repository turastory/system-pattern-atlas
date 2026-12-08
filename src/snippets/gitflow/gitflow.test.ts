import { describe, expect, it } from "vitest";

import { countCommands, gitflow, trunk } from "@/snippets/gitflow/gitflow";

const lines = (commands: readonly { args: readonly string[] }[]) =>
  commands.map((command) => command.args.join(" "));

describe("gitflow plans", () => {
  it("finishes a release into main, tags it, then merges it back into develop", () => {
    expect(lines(gitflow.releaseFinish("1.2"))).toEqual([
      "checkout main",
      "merge --no-ff release-1.2",
      "tag -a 1.2 -m 1.2",
      "checkout develop",
      "merge --no-ff release-1.2",
      "branch -d release-1.2",
    ]);
  });

  it("starts a hotfix from main and bumps the version", () => {
    expect(lines(gitflow.hotfixStart("1.2.1"))).toEqual([
      "checkout -b hotfix-1.2.1 main",
      "commit -a -m Bumped version number to 1.2.1",
    ]);
  });

  it("merges a hotfix into main and develop, or into the open release branch", () => {
    expect(lines(gitflow.hotfixFinish("1.2.1"))).toContain("checkout develop");
    expect(lines(gitflow.hotfixFinish("1.2.1", "release-1.3"))).toContain("checkout release-1.3");
    const merges = (into: string | null) =>
      gitflow.hotfixFinish("1.2.1", into).filter((command) => command.kind === "merge").length;
    expect([merges("develop"), merges(null)]).toEqual([2, 1]);
  });

  it("patches a release from trunk with a cherry-pick of the fix already on main", () => {
    expect(lines(trunk.patch("1.0.0", "1.0.1", "abc123"))).toEqual([
      "checkout -b release-1.0.0 1.0.0",
      "cherry-pick -x abc123",
      "tag -a 1.0.1 -m 1.0.1",
      "checkout main",
    ]);
  });

  it("counts the commands of a plan by kind", () => {
    const plan = [
      ...gitflow.featureStart("orders"),
      ...gitflow.featureFinish("orders"),
      ...gitflow.releaseStart("1.0.0"),
      ...gitflow.releaseFinish("1.0.0"),
    ];
    expect(countCommands(plan)).toEqual({
      branch: 2,
      switch: 3,
      merge: 3,
      tag: 1,
      delete: 2,
      "cherry-pick": 0,
      bump: 1,
      total: 12,
    });
    expect(
      countCommands([
        ...trunk.start("orders"),
        ...trunk.finish("orders"),
        ...trunk.release("1.0.0"),
      ]).total,
    ).toBe(5);
  });
});
