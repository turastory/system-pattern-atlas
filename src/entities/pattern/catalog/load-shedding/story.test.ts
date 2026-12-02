import { describe, expect, it } from "vitest";

import { goodputBetween, replayScene, STORY } from "@/entities/pattern/catalog/load-shedding/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const chapter = (index: number) => {
  const found = STORY.ko.chapters[index];
  if (!found) throw new Error(`no chapter ${index}`);
  return found.scene;
};

/** Goodput while the load holds at 240/s, then over the 3 s after it falls, and the worst p90. */
const surgeOutcome = (index: number) => {
  const scene = chapter(index);
  const sim = replayScene(scene, Infinity);
  const overload = scene.overload;
  if (!overload) throw new Error("no overload");
  const during = sim.buckets.filter(
    (b) =>
      b.startMs >= scene.warmupMs + overload.fromMs && b.startMs < scene.warmupMs + overload.toMs,
  );
  return {
    during: goodputBetween(scene, sim.buckets, overload.fromMs, overload.toMs),
    after: goodputBetween(scene, sim.buckets, overload.toMs, scene.shownMs),
    worstP90: Math.max(...during.map((b) => b.latencyP90 ?? 0)),
    settledP90: during.at(-1)?.latencyP90,
  };
};

describe("load shedding story", () => {
  it("loses goodput without shedding, and stays at 0 for 3 s after the load falls", () => {
    expect(surgeOutcome(0)).toMatchObject({ during: 347, after: 0 });
  });

  it("keeps goodput by dropping old requests, with p90 up to 560 ms", () => {
    expect(surgeOutcome(1)).toMatchObject({ during: 794, worstP90: 560 });
  });

  it("keeps goodput and about 100 ms p90 with adaptive_concurrency, after a 270 ms peak", () => {
    expect(surgeOutcome(2)).toMatchObject({ during: 790, worstP90: 270, settledP90: 100 });
  });

  it("rejects requests under capacity while the first minRTT is measured, then lifts the limit", () => {
    const scene = chapter(3);
    const sim = replayScene(scene, Infinity);
    expect(sim.counters.rejected).toBe(62);
    expect(replayScene(scene, 1100).counters.rejected).toBe(62);
    expect(sim.controller?.concurrencyLimit).toBe(1000);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((entry) => entry.scene)).toEqual(
      STORY.ko.chapters.map((entry) => entry.scene),
    );
  });
});
