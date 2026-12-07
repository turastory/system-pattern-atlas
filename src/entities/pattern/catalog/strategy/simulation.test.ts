import { describe, expect, it } from "vitest";

import { outcomeOf, summaryOf, type SceneId } from "@/entities/pattern/catalog/strategy/simulation";

describe("strategy scenes", () => {
  it("changes every function that switches on the name and its test", () => {
    expect(summaryOf("switch")).toEqual({
      existingFiles: 7,
      existingCode: 4,
      existingTests: 3,
      newFiles: 0,
      added: 24,
      removed: 2,
    });
  });

  it("adds the new policy in new files and one registry line", () => {
    expect(summaryOf("strategy")).toEqual({
      existingFiles: 1,
      existingCode: 1,
      existingTests: 0,
      newFiles: 2,
      added: 56,
      removed: 2,
    });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["switch", "addSwitch", "strategy", "registry", "bench"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
