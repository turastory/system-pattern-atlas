import { describe, expect, it } from "vitest";

import { findRun, outcomeOf } from "@/entities/pattern/catalog/write-skew/simulation";
import { liveOutcome, storeAt } from "@/entities/pattern/catalog/write-skew/stage";
import { STORY } from "@/entities/pattern/catalog/write-skew/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { VERIFIED } from "@/entities/pattern/catalog/write-skew/verifiedRuns";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("write skew story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "anomaly",
      "anomaly",
      "waited",
      "anomaly",
      "waited",
      "aborted",
      "aborted",
    ]);
  });

  it("leaves nobody on call when both commit, and one when T2 waits", () => {
    expect(storeAt(runOf(0), 8).count).toBe(0);
    expect(storeAt(runOf(1), 8).count).toBe(0);
    expect(storeAt(runOf(2), 8).count).toBe(1);
    expect(runOf(2).steps[3]).toMatchObject({ result: "ok-after-wait", rows: 1 });
  });

  it("books the slot twice without a row to lock, once with InnoDB gap locks", () => {
    expect(storeAt(runOf(3), 8)).toMatchObject({ count: 2, violated: true });
    expect(storeAt(runOf(4), 8)).toMatchObject({ count: 1, violated: false });
  });

  it("fails T2's COMMIT with 40001 under SSI and T2's UPDATE with 1213 in InnoDB", () => {
    expect(liveOutcome(runOf(5), 8)).toMatchObject({
      kind: "serialization",
      session: "T2",
      code: "40001",
      afterWait: false,
    });
    expect(runOf(5).steps[7]?.action).toBe("commit");
    expect(liveOutcome(runOf(6), 8)).toMatchObject({ kind: "deadlock", code: "1213" });
    expect(runOf(6).steps[4]?.result).toBe("ok-after-wait");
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
