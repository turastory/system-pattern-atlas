import { describe, expect, it } from "vitest";

import { sceneEnd } from "@/entities/pattern/catalog/duplicate-processing/DuplicateProcessingScene";
import { runScenario, stateAt } from "@/entities/pattern/catalog/duplicate-processing/simulation";
import { STORY } from "@/entities/pattern/catalog/duplicate-processing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const run = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return runScenario(chapter.scene);
};

describe("duplicate processing story", () => {
  it("charges every order once when the batch fits", () => {
    for (const index of [0, 3]) {
      const trace = run(index);
      expect(trace.drained).toBe(true);
      expect(trace.final.timesCharged).toEqual([1, 1, 1, 1, 1, 1]);
    }
  });

  it("charges o-1 and o-2 again after c1 stops before its commit", () => {
    const trace = run(1);
    const crash = trace.events.find((event) => event.kind === "crash");
    const takeover = trace.events.find((event) => event.kind === "assigned");
    expect(takeover && crash ? takeover.at - crash.at : 0).toBe(7_000);
    expect(trace.final.timesCharged).toEqual([2, 2, 1, 1, 1, 1]);
  });

  it("repeats the first batch and never commits when the batch overruns", () => {
    const trace = run(2);
    expect(trace.final.counters.commits).toBe(0);
    expect(trace.final.timesCharged.slice(3)).toEqual([0, 0, 0]);
    const shown = stateAt(trace, sceneEnd(trace)).state;
    expect(shown.timesCharged[0]).toBe(3);
    expect(shown.counters.commitFailures).toBeGreaterThan(0);
  });

  it("answers c2's repeats with the first result under an idempotency key", () => {
    const trace = run(4);
    expect(trace.drained).toBe(true);
    expect(trace.final.counters).toMatchObject({ duplicateCharges: 0, replayed: 2 });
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
