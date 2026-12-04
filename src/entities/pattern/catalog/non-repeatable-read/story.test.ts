import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/non-repeatable-read/copy";
import { captionAt } from "@/entities/pattern/catalog/non-repeatable-read/NonRepeatableReadScene";
import {
  findRun,
  outcomeOf,
  STEP_COUNT,
  tickAt,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import { STORY } from "@/entities/pattern/catalog/non-repeatable-read/story";
import { VERIFIED } from "@/entities/pattern/catalog/non-repeatable-read/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("non-repeatable read story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "non-repeatable",
      "blocked",
      "snapshot",
      "non-repeatable",
      "aborted",
    ]);
  });

  it("returns what the text says T1 read", () => {
    expect(
      STORY.ko.chapters.map((_, index) =>
        tickAt(runOf(index), STEP_COUNT).reads.map((read) => read.value ?? read.error),
      ),
    ).toEqual([
      ["100", "120"],
      ["100", "100"],
      ["100", "100"],
      ["100", "120"],
      ["100", "40001"],
    ]);
  });

  it("finishes T2's UPDATE and COMMIT in the caption once T1 commits under SERIALIZABLE", () => {
    expect(captionAt(runOf(1), STEP_COUNT, COPY.en)).toBe(
      "T1 COMMIT, T2 UPDATE price = 120, T2 COMMIT",
    );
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
