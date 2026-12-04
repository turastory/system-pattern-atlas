import { describe, expect, it } from "vitest";

import { simulate } from "@/entities/pattern/catalog/two-phase-locking/simulation";
import { STORY } from "@/entities/pattern/catalog/two-phase-locking/story";
import { measured, VERIFIED } from "@/entities/pattern/catalog/two-phase-locking/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

/** A recorded step by session, for keys both sessions use. */
const stepOf = (scenario: string, session: string, key: string) =>
  VERIFIED.runs
    .find((run) => run.db === "mysql" && run.scenario === scenario)
    ?.steps.find((step) => step.session === session && step.key === key)?.value;

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return simulate(chapter.scene);
};

describe("two-phase locking story", () => {
  it("ends each chapter's run in the outcome its text describes", () => {
    expect(runOf(0)).toMatchObject({ outcome: "inconsistent", sum: 90 });
    expect(runOf(1)).toMatchObject({ outcome: "serializable", sum: 100 });
    expect(runOf(2).outcome).toBe("cascade");
    expect(runOf(3)).toMatchObject({ outcome: "serializable", sum: 100 });
    expect(runOf(3).frames.at(-1)?.tx.T2.waited).toBe(4);
    expect(runOf(4)).toMatchObject({ outcome: "deadlock", victim: "T2" });
  });

  it("quotes the MySQL 8.4 and PostgreSQL 17 runs as recorded", () => {
    expect(measured("mysql", "strict", "locks-after-read-x")).toMatch(/S,REC_NOT_GAP GRANTED 1/);
    const held = measured("mysql", "strict", "locks-after-write-y").match(/RECORD/g) ?? [];
    expect(held).toHaveLength(4);
    expect(measured("mysql", "strict", "sum-running")).toBe("true");
    expect(measured("mysql", "strict", "sum")).toBe("100");
    expect(measured("mysql", "strict", "sum-ms")).toBe("1519");
    expect(measured("mysql", "repeatable-read", "locks-after-read-x")).toBe("none");
    expect(measured("mysql", "repeatable-read", "sum-running")).toBe("false");
    expect(measured("mysql", "read-blocks-write", "update-ms")).toBe("1516");
    expect(stepOf("deadlock", "T2", "update")).toMatch(/^ERROR 1213 40001/);
    expect(stepOf("deadlock", "T1", "update")).toBe("affected=1 after 512 ms");
    expect([...(measured("mysql", "deadlock", "deadlock-report").match(/\((\d)\)/) ?? [])][1]).toBe(
      "2",
    );
    expect(measured("postgresql", "serializable", "update-running")).toBe("false");
    expect(measured("postgresql", "serializable", "update-ms")).toBe("1");
    expect(measured("postgresql", "serializable", "locks-after-read")).toMatch(/SIReadLock/);
  });

  it("keeps every scene loop under 9 s", () => {
    for (const index of STORY.ko.chapters.keys())
      expect((runOf(index).frames.length - 1) * 700 + 2_200).toBeLessThan(9_000);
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
