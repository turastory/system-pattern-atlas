import { describe, expect, it } from "vitest";

import {
  committedVersion,
  findRun,
  simulate,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import {
  recordedOutcome,
  recordedWait,
  uncommittedWrite,
} from "@/entities/pattern/catalog/optimistic-locking/stage";
import { STORY, type StoryScene } from "@/entities/pattern/catalog/optimistic-locking/story";
import { VERIFIED } from "@/entities/pattern/catalog/optimistic-locking/verifiedRuns";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number): StoryScene => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const recorded = (index: number) => {
  const scene = sceneOf(index);
  if (scene.kind !== "recorded") throw new Error(`chapter ${index} is not a recorded run`);
  return findRun(VERIFIED, scene.run);
};

const model = (index: number) => {
  const scene = sceneOf(index);
  if (scene.kind !== "model") throw new Error(`chapter ${index} is not a model run`);
  return simulate(scene.params);
};

describe("optimistic locking story", () => {
  it("loses T2's first write with 0 rows, then wins the retry at version 3", () => {
    const run = recorded(0);
    expect(recordedOutcome(run)).toEqual({
      kind: "zero-rows",
      code: "",
      waitedMs: 0,
      version: 3,
    });
    expect(committedVersion(run, run.steps.length)).toBe(3);
    expect(recordedWait(run, run.steps.length)).toBeNull();
  });

  it("makes T2's write wait about 1.35 s for T1's uncommitted write in chapter 2", () => {
    const run = recorded(1);
    expect(recordedOutcome(run)).toMatchObject({ kind: "zero-rows", waitedMs: 1350, version: 3 });
    expect(recordedWait(run, 6)).toEqual({ session: "T2", from: 6, to: 6 });
    expect(uncommittedWrite(run, 6)).toEqual({ session: "T1", version: 2 });
    expect(uncommittedWrite(run, 7)).toBeNull();
  });

  it("fails T2's write with 40001 at REPEATABLE READ, then wins the retry", () => {
    expect(recordedOutcome(recorded(2))).toMatchObject({
      kind: "serialization-failure",
      code: "40001",
      version: 3,
    });
  });

  it("has no conflicts when eight writers arrive over 5 s", () => {
    expect(model(3).optimistic.summary).toMatchObject({ commits: 8, conflicts: 0, gaveUp: 0 });
  });

  it("piles up 62 conflicts and 9 give-ups with 16 writers, while the lock queue waits 2.9 s", () => {
    const runs = model(4);
    expect(runs.optimistic.summary).toMatchObject({ conflicts: 62, gaveUp: 9 });
    expect(runs.pessimistic.summary).toMatchObject({ conflicts: 0, commits: 16 });
    expect((runs.pessimistic.summary.maxWaitMs / 1000).toFixed(1)).toBe("2.9");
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
