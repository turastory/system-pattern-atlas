import { describe, expect, it } from "vitest";

import { SceneReplay, STORY } from "@/entities/pattern/catalog/fallback/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return new SceneReplay(chapter.scene).at(Infinity).sim;
};

describe("fallback story", () => {
  it("ends all 12 calls after the outage in errors with no fallback", () => {
    expect(ending(0).counts()).toMatchObject({ primary: 4, error: 12, fixed: 0 });
  });

  it("returns the fixed text after the 600 ms timeout, with no errors", () => {
    const sim = ending(1);
    expect(sim.counts()).toMatchObject({ error: 0, fixed: 9 });
    const late = sim.calls.filter((call) => call.outcome === "fixed");
    expect(late.every((call) => (call.doneAt ?? 0) - call.startAt === 600)).toBe(true);
  });

  it("waits for 4 timeouts, then falls back at once on the 8 calls the open breaker rejects", () => {
    const sim = ending(2);
    const fixed = sim.calls.filter((call) => call.outcome === "fixed");
    expect(fixed.filter((call) => !call.rejected)).toHaveLength(4);
    expect(fixed.filter((call) => call.rejected)).toHaveLength(8);
    expect(sim.counts().error).toBe(0);
  });

  it("overloads the database at 8 queries a second: 9 calls and 5 fulfillment queries fail", () => {
    const sim = ending(3);
    expect(sim.counts()).toMatchObject({ database: 3, error: 9, backgroundFailed: 5 });
    expect(sim.databaseLoad()).toEqual({ perSec: 8, overloaded: true });
  });

  it("keeps the database load at 8 a second with failover, and answers every call", () => {
    const sim = ending(4);
    expect(sim.counts()).toMatchObject({ database: 12, error: 0, backgroundFailed: 0 });
    expect(sim.databaseLoad(2000).perSec).toBe(8);
    expect(sim.databaseLoad(3000).perSec).toBe(8);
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
