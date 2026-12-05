import { describe, expect, it } from "vitest";

import { run } from "@/entities/pattern/catalog/composite-index-order/simulation";
import { STORY } from "@/entities/pattern/catalog/composite-index-order/story";
import { RUN } from "@/entities/pattern/catalog/composite-index-order/verifiedRun";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const traceOf = (index: number) => {
  const scene = STORY.ko.chapters[index]?.scene;
  if (!scene || scene === "run") throw new Error(`chapter ${index} has no model run`);
  return run(scene);
};

describe("composite index order story", () => {
  it("ends each model run the way its chapter says", () => {
    expect(traceOf(0)).toMatchObject({ seeks: 1, reads: 4, matches: 4 });
    expect(traceOf(1)).toMatchObject({ reads: 4, matches: 2, filterColumns: ["status"] });
    expect(traceOf(2)).toMatchObject({ reads: 2, matches: 2 });
    expect(traceOf(3)).toMatchObject({ reads: 2, isSorted: false });
    expect(traceOf(4)).toMatchObject({ seeks: 0, reads: 24, matches: 6 });
    expect(traceOf(5)).toMatchObject({ seeks: 3, reads: 6, matches: 6 });
  });

  it("draws the recorded runs in the last chapter with the numbers its text gives", () => {
    expect(STORY.ko.chapters.at(-1)?.scene).toBe("run");
    expect(
      RUN.mysql.map((condition) => [condition.keyLen, condition.read, condition.returned]),
    ).toEqual([
      [4, 5_000, 5_000],
      [5, 1_000, 1_000],
      [10, 214, 214],
      [10, 3_214, 856],
      [10, 1_069, 214],
    ]);
    expect(RUN.skip).toMatchObject({
      seeks: 401,
      read: 200_000,
      noSkipRead: 1_000_000,
      manyForcedSeeks: 100_001,
    });
    expect(RUN.pg).toMatchObject({ pg17Buffers: 3_835, pg18IndexSearches: 202, pg18Buffers: 934 });
    expect(RUN.order.gapRead).toBe(5_000);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
