import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/lost-update/copy";
import { captionAt } from "@/entities/pattern/catalog/lost-update/LostUpdateScene";
import { findRun, outcomeOf, STEP_COUNT } from "@/entities/pattern/catalog/lost-update/simulation";
import { counterAt } from "@/entities/pattern/catalog/lost-update/stage";
import { STORY } from "@/entities/pattern/catalog/lost-update/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

describe("lost update story", () => {
  it("shows the outcome each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(findRun(VERIFIED, chapter.scene)))).toEqual(
      ["lost", "aborted", "lost", "both", "both", "conflict"],
    );
  });

  it("ends each counter at the value the text names", () => {
    expect(STORY.ko.chapters.map((_, index) => counterAt(runOf(index), STEP_COUNT).value)).toEqual([
      1, 1, 1, 2, 2, 1,
    ]);
  });

  it("fails T2's UPDATE with 40001 after a wait on PostgreSQL REPEATABLE READ", () => {
    const failed = runOf(1).steps.find((step) => step.result.startsWith("error"));
    expect(failed).toMatchObject({ session: "T2", result: "error-after-wait", sqlstate: "40001" });
  });

  it("names the statement a blocked session waits on", () => {
    expect(captionAt(runOf(0), 6, COPY.en)).toBe("T2 UPDATE wait");
    expect(captionAt(runOf(1), 7, COPY.en)).toBe("T1 COMMIT, T2 UPDATE ERROR 40001");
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
