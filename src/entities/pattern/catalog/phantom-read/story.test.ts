import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/phantom-read/copy";
import { captionAt } from "@/entities/pattern/catalog/phantom-read/PhantomReadScene";
import {
  findRun,
  outcomeOf,
  STEP_COUNT,
  tickAt,
} from "@/entities/pattern/catalog/phantom-read/simulation";
import { STORY } from "@/entities/pattern/catalog/phantom-read/story";
import { VERIFIED } from "@/entities/pattern/catalog/phantom-read/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("phantom read story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(findRun(VERIFIED, chapter.scene)))).toEqual(
      ["phantom", "hidden", "phantom", "blocked", "phantom"],
    );
  });

  it("returns what the text says T1 got", () => {
    const results = STORY.ko.chapters.map((_, index) =>
      tickAt(runOf(index), STEP_COUNT).t1.map((result) => result.ids ?? result.affected),
    );
    expect(results).toEqual([
      [
        [1, 2],
        [1, 2, 4],
        [1, 2, 4],
      ],
      [[1, 2], 2, [1, 2]],
      [[1, 2], 3, [1, 2, 4]],
      [
        [1, 2],
        [1, 2],
        [1, 2],
      ],
      [
        [1, 2],
        [1, 2, 4],
        [1, 2, 4],
      ],
    ]);
  });

  it("finishes T2's INSERT and COMMIT once T1 commits under next-key locks", () => {
    expect(captionAt(runOf(3), STEP_COUNT, COPY.en)).toBe("T1 COMMIT, T2 INSERT +4, T2 COMMIT");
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
