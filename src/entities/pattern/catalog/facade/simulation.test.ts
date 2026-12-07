import { describe, expect, it } from "vitest";

import {
  clientChanges,
  facadeChange,
  outcomeOf,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/facade/simulation";

describe("facade scenes", () => {
  it("changes every client and its test when clients call the subsystems", () => {
    expect(summaryOf("direct")).toEqual({ callerFiles: 8, clientFiles: 8, added: 32, removed: 8 });
    expect(clientChanges("direct").map((c) => `${c.code.added}-${c.test.added}`)).toEqual([
      "5-3",
      "5-3",
      "5-3",
      "5-3",
    ]);
  });

  it("changes only the facade behind one method", () => {
    expect(summaryOf("facade")).toEqual({ callerFiles: 2, clientFiles: 0, added: 8, removed: 2 });
    expect(facadeChange("facade")).toEqual({
      code: { added: 5, removed: 1 },
      test: { added: 3, removed: 1 },
    });
    expect(clientChanges("facade").every((c) => c.code.added + c.test.added === 0)).toBe(true);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["direct", "changeDirect", "facade", "bypass", "grown"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
