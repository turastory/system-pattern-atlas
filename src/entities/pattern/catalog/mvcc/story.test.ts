import { describe, expect, it } from "vitest";

import { stageRun, stateAt } from "@/entities/pattern/catalog/mvcc/stage";
import { STORY } from "@/entities/pattern/catalog/mvcc/story";

const runOf = (index: number) => {
  const chapter = STORY.ko[index];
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

  it("keeps every scene loop under 9 s", () => {
    for (const index of STORY.ko.keys())
      expect(runOf(index).events.length * 520 + 2_000).toBeLessThan(9_000);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.map((chapter) => chapter.scene),
    );
  });
});
