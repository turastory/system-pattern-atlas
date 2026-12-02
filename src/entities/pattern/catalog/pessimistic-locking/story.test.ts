import { describe, expect, it } from "vitest";

import {
  durationMs,
  findRun,
  outcomeOf,
} from "@/entities/pattern/catalog/pessimistic-locking/simulation";
import {
  committedState,
  liveOutcome,
  playback,
  storeAt,
} from "@/entities/pattern/catalog/pessimistic-locking/stage";
import { STORY } from "@/entities/pattern/catalog/pessimistic-locking/story";
import { VERIFIED } from "@/entities/pattern/catalog/pessimistic-locking/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return findRun(VERIFIED, chapter.scene);
};

const endOf = (index: number) => {
  const run = runOf(index);
  return { run, end: durationMs(run) };
};

describe("pessimistic locking story", () => {
  it("ends each recorded run the way its chapter says", () => {
    expect(STORY.ko.chapters.map((_, index) => outcomeOf(runOf(index)))).toEqual([
      "waited",
      "timeout",
      "skipped-to-next",
      "nowait-error",
      "skipped-to-next",
      "serialization-failure",
    ]);
  });

  it("waits about 1.9 s, then reads 70 and ends at 40", () => {
    const { run, end } = endOf(0);
    expect(liveOutcome(run, end)).toMatchObject({ kind: "waited", rows: "70" });
    expect(Math.round((run.steps[3]?.waitedMs ?? 0) / 100) / 10).toBe(1.9);
    expect(committedState(storeAt(run, end))).toBe("balance=40");
  });

  it("times out after 1 s with 55P03 and rejects the next SELECT with 25P02", () => {
    const run = runOf(1);
    expect(liveOutcome(run, durationMs(run))).toMatchObject({ kind: "timeout", code: "55P03" });
    expect(run.steps[5]).toMatchObject({ action: "read", sqlstate: "25P02" });
  });

  it("hands T2 job 2 without waiting on PostgreSQL, and makes its UPDATE wait on InnoDB", () => {
    const pg = runOf(2);
    expect(liveOutcome(pg, durationMs(pg))).toMatchObject({ rows: "id=2", laterWaitMs: 0 });
    const innodb = runOf(4);
    expect(liveOutcome(innodb, durationMs(innodb))).toMatchObject({ rows: "id=2" });
    expect(
      (liveOutcome(innodb, durationMs(innodb)) as { laterWaitMs: number }).laterWaitMs,
    ).toBeGreaterThan(200);
  });

  it("fails bob's NOWAIT with 3572 after T1 scanned through the unindexed column", () => {
    const run = runOf(3);
    expect(liveOutcome(run, durationMs(run))).toMatchObject({ code: "3572" });
    const nowait = run.steps[3]?.issuedMs ?? 0;
    expect(storeAt(run, nowait).rows[1]?.holders).toEqual([
      { session: "T1", mode: "update", scanned: true },
    ]);
  });

  it("fails T2 with 40001 at REPEATABLE READ and ends at 70", () => {
    const { run, end } = endOf(5);
    expect(liveOutcome(run, end)).toMatchObject({ code: "40001" });
    expect(committedState(storeAt(run, end))).toBe("balance=70");
  });

  it("keeps every scene loop under 9 s", () => {
    for (const index of STORY.ko.chapters.keys()) {
      expect(playback(runOf(index), 520, 300).endMs + 2_200).toBeLessThan(9_000);
    }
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
