import { describe, expect, it } from "vitest";

import {
  carried,
  outcomeOf,
  summaryOf,
  type SceneId,
} from "@/entities/pattern/catalog/yagni/simulation";

describe("yagni scenes", () => {
  it("carries more code and tests in the plugin design", () => {
    expect(carried()).toEqual({ code: 94, test: 80, tests: 10 });
  });

  it("costs about the same for the change that came", () => {
    expect(summaryOf("stream", "simple")).toEqual({
      files: 5,
      created: 0,
      added: 29,
      removed: 11,
      touchedCodeLines: 46,
    });
    expect(summaryOf("stream", "plugin")).toEqual({
      files: 6,
      created: 0,
      added: 30,
      removed: 12,
      touchedCodeLines: 107,
    });
  });

  it("costs less in the plugin design for the change it presumed", () => {
    expect(summaryOf("json", "simple")).toMatchObject({
      files: 5,
      created: 2,
      added: 59,
      removed: 5,
    });
    expect(summaryOf("json", "plugin")).toMatchObject({
      files: 3,
      created: 2,
      added: 44,
      removed: 1,
    });
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["build", "odds", "stream", "json", "deadcode"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
