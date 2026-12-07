import { describe, expect, it } from "vitest";

import {
  changedFiles,
  outcomeOf,
  stockAfter,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/command/simulation";

describe("command scenes", () => {
  it("changes every invoker and its test when invokers call the catalog", () => {
    expect(summaryOf("direct")).toEqual({ files: 6, invokerFiles: 6, added: 52, removed: 0 });
  });

  it("adds a command file, its test and a registry line otherwise", () => {
    expect(summaryOf("command")).toEqual({ files: 3, invokerFiles: 0, added: 32, removed: 3 });
    expect(changedFiles("command").map((diff) => diff.file)).toEqual([
      "commands/discount.go",
      "commands/discount_test.go",
      "commands/registry.go",
    ]);
  });

  it("applies a redelivered restock twice without a key and once with one", () => {
    expect([stockAfter(1, false), stockAfter(2, false)]).toEqual([15, 20]);
    expect([stockAfter(1, true), stockAfter(2, true)]).toEqual([15, 15]);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["direct", "addDirect", "addCommand", "undo", "queue"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
