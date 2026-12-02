import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/dual-write/simulation";
import { STORY } from "@/entities/pattern/catalog/dual-write/story";

describe("dual write story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.map((chapter) => runScenario(chapter.scene).outcome)).toEqual([
      "consistent",
      "stale-order",
      "consistent",
      "missing-update",
      "phantom",
      "consistent",
    ]);
  });

  it("rejects the late write in the versioned and log chapters", () => {
    const conflicts = STORY.ko.map(
      (chapter) => runScenario(chapter.scene).final.counters.conflicts,
    );
    expect(conflicts).toEqual([0, 0, 1, 0, 0, 1]);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
