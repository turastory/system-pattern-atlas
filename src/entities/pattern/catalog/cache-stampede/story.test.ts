import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/cache-stampede/copy";
import {
  CacheStampedeSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/cache-stampede/simulation";
import { statusOf } from "@/entities/pattern/catalog/cache-stampede/StampedeScene";
import { STORY, type StampedeRun } from "@/entities/pattern/catalog/cache-stampede/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const play = (params: SimulationParams, ms: number) => {
  const sim = new CacheStampedeSimulation(params);
  sim.advance(ms);
  return sim;
};

const endOf = (index: number) => play(sceneOf(index).params, sceneOf(index).runMs);

const loopMs = (scene: StampedeRun) => scene.runMs / scene.speed;

describe("cache stampede story", () => {
  it("sends the queries each chapter's text describes", () => {
    expect(STORY.ko.chapters.map((_, index) => endOf(index).totals().queriesByKind)).toEqual([
      { load: 100, early: 0, background: 0, uncached: 0 },
      { load: 200, early: 0, background: 0, uncached: 0 },
      { load: 1, early: 0, background: 0, uncached: 0 },
      { load: 2, early: 0, background: 0, uncached: 399 },
      { load: 0, early: 0, background: 1, uncached: 0 },
      { load: 0, early: 5, background: 0, uncached: 0 },
    ]);
  });

  it("keeps the database busy until 7 s, then 22 s with a 1 s recompute", () => {
    expect(endOf(0).totals()).toMatchObject({ dbBusyUntil: 7000, maxLatencyMs: 4550 });
    expect(endOf(1).totals().dbBusyUntil).toBe(22_000);
    expect(endOf(0).cacheState()).toBe("fresh");
    expect(endOf(1).cacheState()).toBe("fresh");
  });

  it("holds up to 90 requests on the lock, and sends waiters on from 7 s past the timeout", () => {
    expect(Math.max(...endOf(2).ticks.map((tick) => tick.waiting))).toBe(90);
    const uncachedFrom = endOf(3).ticks.find((tick) => tick.at > 2000 && tick.queries > 0)?.at;
    expect(uncachedFrom).toBe(7000);
    expect(play(sceneOf(3).params, 9000).totals().queriesByKind.uncached).toBe(399);
  });

  it("serves 100 stale answers at once, but not from a cold cache", () => {
    expect(endOf(4).totals()).toMatchObject({ stale: 100, maxLatencyMs: 0 });
    expect(play({ ...sceneOf(4).params, scenario: "cold-start" }, 9000).totals().queries).toBe(100);
    expect(endOf(5).ticks.every((tick) => tick.cache === "fresh")).toBe(true);
  });

  it("ends each scene on its status and loops within 3 to 9 s", () => {
    expect(STORY.ko.chapters.map((_, index) => statusOf(endOf(index), COPY.ko).text)).toEqual([
      "다시 채움, 쿼리 100",
      "다시 채움, 쿼리 200",
      "다시 채움, 쿼리 1",
      "스탬피드, DB 쿼리 401",
      "다시 채움, 쿼리 1",
      "다시 채움, 쿼리 1",
    ]);
    for (const chapter of STORY.ko.chapters) {
      expect(loopMs(chapter.scene)).toBeGreaterThanOrEqual(3000);
      expect(loopMs(chapter.scene)).toBeLessThanOrEqual(8000);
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
