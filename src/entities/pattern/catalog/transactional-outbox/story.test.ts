import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/transactional-outbox/simulation";
import { STORY } from "@/entities/pattern/catalog/transactional-outbox/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("transactional outbox story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => runScenario(chapter.scene).outcome)).toEqual([
      "lost",
      "phantom",
      "consistent",
      "duplicate-applied",
      "duplicate-ignored",
      "consistent",
    ]);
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
