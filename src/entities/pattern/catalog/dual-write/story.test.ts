import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/dual-write/simulation";
import { STORY } from "@/entities/pattern/catalog/dual-write/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("dual write story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => runScenario(chapter.scene).outcome)).toEqual([
      "consistent",
      "stale-order",
      "consistent",
      "missing-update",
      "phantom",
      "consistent",
    ]);
  });

  it("rejects the late write in the versioned and log chapters", () => {
    const conflicts = STORY.ko.chapters.map(
      (chapter) => runScenario(chapter.scene).final.counters.conflicts,
    );
    expect(conflicts).toEqual([0, 0, 1, 0, 0, 1]);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
