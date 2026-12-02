import { describe, expect, it } from "vitest";

import { stageRun, stateAt } from "@/entities/pattern/catalog/mvcc/stage";
import { STORY } from "@/entities/pattern/catalog/mvcc/story";
import { measured, VERIFIED } from "@/entities/pattern/catalog/mvcc/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const num = (text: string, pattern: RegExp) => Number(pattern.exec(text)?.[1] ?? Number.NaN);

/** Transactions in a recorded MySQL update step, from "(10000 transactions)". */
const transactions = (scenario: string, key: string) =>
  num(
    VERIFIED.runs
      .find((run) => run.db === "mysql" && run.scenario === scenario)
      ?.steps.find((step) => step.key === key)?.statement ?? "",
    /\((\d+) transactions\)/,
  );

const runOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return stageRun(chapter.scene);
};

const endOf = (index: number) => {
  const run = runOf(index);
  return stateAt(run, run.events.length);
};

describe("mvcc story", () => {
  it("stops the table at 3 pages when autovacuum frees slots and nothing holds them", () => {
    const run = runOf(0);
    expect(Math.max(...run.events.map((event) => event.state.pages))).toBe(3);
    expect(endOf(0)).toMatchObject({ pages: 3, held: 0 });
  });

  it("removes nothing while L stays open: the table grows to 7 pages and L reads a0", () => {
    const run = runOf(1);
    const vacuums = run.events.filter((event) => event.kind === "vacuum");
    expect(vacuums.map((event) => event.state.cleanup?.removed)).toEqual([0, 0, 0]);
    expect(endOf(1)).toMatchObject({ pages: 7, longRead: { value: 0 } });
  });

  it("removes 16 dead tuples after L commits at tick 4, and the table stays at 5 pages", () => {
    const run = runOf(2);
    const after = run.events.find((event) => event.kind === "vacuum" && event.tick === 4);
    expect(after?.state.cleanup).toMatchObject({ removed: 16, held: 0 });
    expect(endOf(2)).toMatchObject({ pages: 5, dead: 0 });
  });

  it("piles up undo on InnoDB while L is open, then purges it, and keeps 1 page", () => {
    const run = runOf(3);
    const commit = run.events.findIndex((event) => event.kind === "commit");
    expect(run.events[commit - 1]?.state.historyListLength).toBe(4);
    expect(run.events[commit + 1]).toMatchObject({
      kind: "purge",
      state: { cleanup: { removed: 16 } },
    });
    expect(run.events.every((event) => event.state.pages === 1)).toBe(true);
  });

  it("records the PostgreSQL page counts the story quotes", () => {
    const bloat = (key: string) => measured("postgresql", "bloat", key);
    expect(Number(bloat("pages-start"))).toBe(173);
    expect(Number(bloat("pages-updated"))).toBe(863);
    expect(num(bloat("vacuum-after"), /tuples: (\d+) removed/)).toBe(40_000);
    expect(Number(bloat("pages-after-vacuum"))).toBe(863);
    expect(Number(bloat("pages-reused"))).toBe(863);
    expect(Number(bloat("pages-vacuum-full"))).toBe(173);
    expect(Number(bloat("control-pages"))).toBe(345);
  });

  it("records the InnoDB history list lengths the story quotes", () => {
    expect(transactions("hot-row", "updates")).toBe(10_000);
    expect(Number(measured("mysql", "hot-row", "hll-start"))).toBe(24);
    expect(Number(measured("mysql", "hot-row", "hll-held"))).toBe(10_003);
    const hot = measured("mysql", "hot-row", "hll-after").split(",").map(Number);
    expect(hot[1]).toBe(1_604);
    // With only four update transactions, the length did not go down for 10 s.
    expect(transactions("history", "update-all-x4")).toBe(4);
    const held = Number(measured("mysql", "history", "hll-held"));
    const after = measured("mysql", "history", "hll-after").split(",").map(Number);
    for (const length of after) expect(length).toBeGreaterThanOrEqual(held);
    // Neither the table file nor the undo tablespaces grew.
    expect(measured("mysql", "history", "sizes-held")).toBe(
      measured("mysql", "history", "sizes-start"),
    );
  });

  it("keeps every scene loop under 9 s", () => {
    for (const index of STORY.ko.chapters.keys())
      expect(runOf(index).events.length * 520 + 2_000).toBeLessThan(9_000);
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
