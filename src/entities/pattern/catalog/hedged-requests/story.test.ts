import { describe, expect, it } from "vitest";

import { SCENES, SceneReplay, STORY } from "@/entities/pattern/catalog/hedged-requests/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return new SceneReplay(chapter.scene).at(Infinity).sim;
};

/** Mean latency of reads started during the slowdown (0.8 s to 2.2 s). */
const slowdownMean = (sim: ReturnType<typeof ending>) => {
  const during = sim
    .finished()
    .filter((item) => item.read.startAt >= 800 && item.read.startAt < 2200);
  return during.reduce((sum, item) => sum + item.latencyMs, 0) / during.length;
};

describe("hedged requests story", () => {
  it("waits 980 ms for the read stuck on the paused replica without hedging", () => {
    const sim = ending(0);
    expect(sim.extraLoad()).toBe(0);
    expect(sim.maxLatency()).toBe(980);
    const others = sim.finished().filter((item) => item.latencyMs < 500);
    expect(Math.min(...others.map((item) => item.latencyMs))).toBe(130);
    expect(Math.max(...others.map((item) => item.latencyMs))).toBe(170);
  });

  it("doubles the attempts and keeps every read under 160 ms when sending to two at once", () => {
    const sim = ending(1);
    expect(sim.extraLoad()).toBe(1);
    expect(sim.maxLatency()).toBe(160);
  });

  it("cuts the slowest read to 370 ms with 11% extra attempts after a 200 ms delay", () => {
    const sim = ending(2);
    expect(sim.maxLatency()).toBe(370);
    expect(Math.round(sim.extraLoad() * 100)).toBe(11);
    // The hedges answered the reads stuck on B, and the copies left on B were cancelled.
    const hedged = sim.reads.filter((read) => read.copies > 1);
    expect(hedged.every((read) => read.wonBy === 2)).toBe(true);
    expect(
      sim.copies.filter((copy) => copy.replica === "B" && copy.state === "cancelled"),
    ).toHaveLength(hedged.length);
  });

  it("adds 47% extra load and barely shortens latency when every replica slows", () => {
    const hedging = ending(3);
    const without = new SceneReplay({
      ...SCENES.slowAll,
      params: { ...SCENES.slowAll.params, hedgingDelayMs: null },
    }).at(Infinity).sim;
    expect(Math.round(hedging.extraLoad() * 100)).toBe(47);
    expect(Math.round(slowdownMean(without))).toBe(378);
    expect(Math.round(slowdownMean(hedging))).toBe(351);
  });

  it("holds the extra load to 5% with the budget, at about the latency of no hedging", () => {
    const sim = ending(4);
    expect(Math.round(sim.extraLoad() * 100)).toBe(5);
    expect(Math.round(slowdownMean(sim))).toBe(376);
    expect(sim.reads.some((read) => read.refused > 0)).toBe(true);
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
