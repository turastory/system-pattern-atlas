import { describe, expect, it } from "vitest";

import { runFor } from "@/entities/pattern/catalog/gap-lock/simulation";
import { indexRowsAt, liveOutcome } from "@/entities/pattern/catalog/gap-lock/stage";
import { STORY } from "@/entities/pattern/catalog/gap-lock/story";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runFor(VERIFIED, chapter.scene);
};

const endOf = (index: number) => {
  const run = runOf(index);
  return liveOutcome(run, run.steps.length);
};

describe("gap lock story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((_, index) => endOf(index).kind)).toEqual([
      "blocked",
      "blocked",
      "blocked",
      "deadlock",
      "duplicate",
      "free",
    ]);
  });

  it("locks the gap (20, 30) for the missing room 25 and makes only room 25 wait", () => {
    expect(endOf(0)).toMatchObject({ rooms: [25], holder: "T1", done: true });
    const row = indexRowsAt(runOf(0), 6)[0];
    expect(row?.locks.map((lock) => [lock.session, lock.mode, lock.waiting])).toEqual([
      ["T1", "X,GAP", false],
      ["T2", "X,GAP,INSERT_INTENTION", true],
    ]);
  });

  it("makes rooms 15 and 25 wait on room = 20, and every INSERT wait without an index", () => {
    expect(endOf(1)).toMatchObject({ rooms: [15, 25] });
    expect(endOf(2)).toMatchObject({ rooms: [15, 25] });
    const primary = indexRowsAt(runOf(2), 4).find((row) => row.index === "PRIMARY");
    expect(primary?.locks.map((lock) => lock.mode)).toEqual(["X", "X", "X", "X"]);
  });

  it("rolls T2 back with 1213 at REPEATABLE READ and books room 25 twice at READ COMMITTED", () => {
    expect(endOf(3)).toMatchObject({ step: { session: "T2", errorCode: "1213" } });
    expect(endOf(4)).toMatchObject({ room: 25 });
    expect(runOf(4).steps.every((step) => (step.locks ?? []).length === 0)).toBe(true);
  });

  it("lets PostgreSQL insert room 25 without waiting", () => {
    expect(endOf(5)).toMatchObject({ kind: "free", inserts: 3 });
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
