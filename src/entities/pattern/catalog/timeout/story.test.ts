import { describe, expect, it } from "vitest";

import { replayScene, STORY } from "@/entities/pattern/catalog/timeout/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return replayScene(chapter.scene, Infinity);
};

describe("timeout story", () => {
  it("fills every worker and rejects requests when nothing times out", () => {
    const { sim, featured } = ending(0);
    expect(sim.peakBusy).toBe(sim.params.workers);
    expect(sim.counters.rejected).toBeGreaterThan(0);
    expect(featured?.endedAt).toBeNull();
  });

  it("ends stuck requests with 504 at the route timeout, without retrying them", () => {
    const { sim } = ending(1);
    expect(sim.counters.rejected).toBe(0);
    expect(sim.counters.timeout).toBeGreaterThan(0);
    expect(sim.counters.retries).toBe(0);
  });

  it("cuts stuck attempts at per_try_timeout and retries them, so most requests succeed", () => {
    const { sim } = ending(2);
    expect(sim.counters.retries).toBeGreaterThan(0);
    expect(sim.counters["per-try-timeout"] + sim.counters.timeout).toBeLessThan(
      sim.counters.retries,
    );
  });

  it("cuts healthy replies when per_try_timeout is below the latency tail", () => {
    const { sim } = ending(3);
    expect(sim.counters.retries).toBeGreaterThan(0);
    expect(Math.round(sim.latencyPercentile(50) / 10) * 10).toBe(60);
    expect(Math.round(sim.latencyPercentile(99.9) / 10) * 10).toBe(240);
  });

  it("ends requests to an unreachable service with 503 from connect_timeout", () => {
    const { sim, featured } = ending(4);
    expect(sim.counters["connect-failure"]).toBeGreaterThan(0);
    expect(sim.counters.timeout).toBe(0);
    expect(featured?.log.every((attempt) => attempt.end === "connect-timeout")).toBe(true);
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
