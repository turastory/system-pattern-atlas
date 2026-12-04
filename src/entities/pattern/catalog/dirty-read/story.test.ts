import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/dirty-read/copy";
import { captionAt } from "@/entities/pattern/catalog/dirty-read/DirtyReadScene";
import {
  findRun,
  outcomeOf,
  STEP_COUNT,
  tickAt,
} from "@/entities/pattern/catalog/dirty-read/simulation";
import { STORY } from "@/entities/pattern/catalog/dirty-read/story";
import { VERIFIED } from "@/entities/pattern/catalog/dirty-read/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("dirty read story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "dirty",
      "blocked",
      "committed-only",
      "committed-only",
    ]);
  });

  it("returns what the text says T2 read", () => {
    expect(
      STORY.ko.chapters.map((_, index) =>
        tickAt(runOf(index), STEP_COUNT).reads.map((read) => read.value),
      ),
    ).toEqual([
      ["0", "1"],
      ["1", "1"],
      ["1", "1"],
      ["1", "1"],
    ]);
  });

  it("finishes T2's SELECT in the caption when T1 rolls back under SERIALIZABLE", () => {
    expect(captionAt(runOf(1), 5, COPY.en)).toBe("T1 ROLLBACK, T2 SELECT 1");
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
