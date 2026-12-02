import { describe, expect, it } from "vitest";

import { runScenario } from "@/entities/pattern/catalog/poison-message/simulation";
import { poisonFate } from "@/entities/pattern/catalog/poison-message/stage";
import { STORY } from "@/entities/pattern/catalog/poison-message/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runScenario(chapter.scene);
};

describe("poison message story", () => {
  it("ends each chapter the way its text says", () => {
    expect(STORY.ko.chapters.map((chapter) => runScenario(chapter.scene).outcome)).toEqual([
      "stuck",
      "stuck",
      "skipped",
      "skipped",
      "stuck",
      "parked",
    ]);
    expect(
      STORY.ko.chapters.map((chapter) => poisonFate(runScenario(chapter.scene).final)),
    ).toEqual(["failed", "failed", "lost", "logged", "failed", "parked"]);
  });

  it("stops at o-3 and lets the lag reach 14 by step 16", () => {
    const trace = run(0);
    expect(trace.steps.find((step) => step.kinds.includes("failed"))?.step).toBe(3);
    expect(trace.final).toMatchObject({ lag: 14, position: 2 });
  });

  it("fails again after the 4.5 s restart without writing the backlog", () => {
    const trace = run(1);
    const restart = trace.steps.find((step) => step.kinds.includes("restart"));
    expect(restart?.at).toBe(4500);
    expect(restart?.kinds).toContain("failed");
    expect(trace.final.written).toEqual(["o-1", "o-2"]);
    expect(trace.final.counters).toMatchObject({ failures: 2, restarts: 1 });
  });

  it("keeps flowing past o-3 once it is skipped", () => {
    expect(run(2).final).toMatchObject({ taskState: "RUNNING", lag: 0 });
    expect(run(2).final.written).not.toContain("o-3");
    expect(run(3).final.errorLog).toHaveLength(1);
  });

  it("adds a dead-letter copy on every failure when the task is not tolerant", () => {
    expect(run(4).final.deadLetter).toHaveLength(2);
    expect(run(5).final.deadLetter.map((record) => record.key)).toEqual(["o-3"]);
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
