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

const runOf = (index: number) => {
  const chapter = STORY.ko[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("phantom read story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.map((chapter) => outcomeOf(findRun(VERIFIED, chapter.scene)))).toEqual([
      "phantom",
      "hidden",
      "phantom",
      "blocked",
      "phantom",
    ]);
  });

  it("returns what the text says T1 got", () => {
    const results = STORY.ko.map((_, index) =>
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

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
