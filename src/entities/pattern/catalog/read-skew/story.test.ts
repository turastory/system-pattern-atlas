import { describe, expect, it } from "vitest";

import { outcomeOf } from "@/entities/pattern/catalog/isolation-levels/replay";
import { readerAt, runFor } from "@/entities/pattern/catalog/read-skew/simulation";
import { STORY } from "@/entities/pattern/catalog/read-skew/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runFor(chapter.scene);
};

describe("read skew story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "anomaly",
      "hidden",
      "anomaly",
      "waited",
    ]);
    expect(STORY.ko.chapters.map((_, index) => readerAt(runOf(index), 8).sum)).toEqual([
      110, 100, 110, 100,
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
