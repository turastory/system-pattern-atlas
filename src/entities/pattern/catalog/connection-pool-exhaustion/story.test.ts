import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/connection-pool-exhaustion/copy";
import { playRun, statusOf } from "@/entities/pattern/catalog/connection-pool-exhaustion/PoolScene";
import { inUse, stagePhase } from "@/entities/pattern/catalog/connection-pool-exhaustion/stage";
import { STORY } from "@/entities/pattern/catalog/connection-pool-exhaustion/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const endOf = (index: number) => playRun(sceneOf(index), sceneOf(index).runMs);

describe("connection pool exhaustion story", () => {
  it("ends each run in the phase its chapter describes", () => {
    expect(STORY.ko.chapters.map((_, index) => stagePhase(endOf(index)))).toEqual([
      "waiting",
      "waiting",
      "timing-out",
      "held",
      "held",
      "timing-out",
    ]);
    expect(statusOf(playRun(sceneOf(0), 1000), COPY.en).text).toBe("steady");
  });

  it("fills the pool at 6 s and gives reports all ten connections just after 7.5 s", () => {
    expect(inUse(playRun(sceneOf(0), 5900), "main")).toBeLessThan(10);
    expect(inUse(playRun(sceneOf(0), 6000), "main")).toBe(10);
    const reportsHoldAll = (ms: number) =>
      playRun(sceneOf(0), ms)
        .connections()
        .every((view) => view.holder === "reports");
    expect(reportsHoldAll(7500)).toBe(false);
    expect(reportsHoldAll(7510)).toBe(true);
  });

  it("turns the wait into about 4 s of /orders latency without failures", () => {
    const sim = endOf(1);
    expect(Math.round(sim.ordersMeanLatency(13_000, 15_000) / 1000)).toBe(4);
    expect(sim.totals().ordersFailed).toBe(0);
  });

  it("fails every /orders from 8 s with connectionTimeout 1000, 401 by 12 s", () => {
    const sim = endOf(2);
    expect(sim.successRate("orders", 8000, 12_000)).toBe(0);
    expect(sim.totals().ordersFailed).toBe(401);
    expect(sim.lastError).toBe(
      "app - Connection is not available, request timed out after 1000ms " +
        "(total=10, active=10, idle=0, waiting=100)",
    );
  });

  it("keeps /orders at 20 ms by cancelling 16 reports, or by a 3-connection reports pool", () => {
    expect(endOf(3).totals()).toMatchObject({ ordersMaxLatencyMs: 20, statementTimeouts: 16 });
    const split = endOf(4);
    expect(split.totals().ordersMaxLatencyMs).toBe(20);
    expect(split.waiters().filter((wait) => wait.pool === "reports")).toHaveLength(14);
  });

  it("drains the pool through leaks while the database runs nothing", () => {
    const sim = endOf(5);
    expect(sim.totals().leakWarnings).toBe(10);
    expect(sim.runningQueries).toBe(0);
    expect(sim.successRate("orders", 9000, 14_000)).toBe(0);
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
