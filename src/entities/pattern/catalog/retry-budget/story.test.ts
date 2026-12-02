import { describe, expect, it } from "vitest";

import { TICK_MS } from "@/entities/pattern/catalog/retry-budget/simulation";
import { replayScene, STORY } from "@/entities/pattern/catalog/retry-budget/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const round = (value: number) => Math.round(value * 1000) / 1000;

const ending = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  const sim = replayScene(chapter.scene, Infinity);
  const { fromMs, toMs } = chapter.scene.measure;
  return { sim, fromMs, toMs };
};

describe("retry budget story", () => {
  it("sends close to 3 attempts per call in the outage without a budget", () => {
    const { sim, fromMs, toMs } = ending(0);
    expect(round(sim.amplification(fromMs, toMs))).toBe(2.9);
    expect(sim.counters.retriesSuppressed).toBe(0);
  });

  it("stops retries once the tokens fall to half, and resumes them about 5 s after recovery", () => {
    const { sim, fromMs, toMs } = ending(1);
    expect(round(sim.amplification(fromMs, toMs))).toBe(1.13);
    expect(sim.totals(fromMs, toMs).retriesSuppressed).toBeGreaterThan(0);
    const scene = STORY.ko.chapters[1]?.scene;
    if (!scene) throw new Error("no scene");
    expect(replayScene(scene, toMs).level?.value).toBe(0);
    // Retries may go out again once tokens pass 51: about 5 s after the outage, inside the run.
    let resumeAt = toMs;
    while ((replayScene(scene, resumeAt).level?.value ?? 0) <= 51) resumeAt += TICK_MS;
    expect(resumeAt).toBe(9100);
    expect(resumeAt).toBeLessThan(scene.shownToMs);
  });

  it("drops retries that would have succeeded when 20% of attempts fail", () => {
    const { sim, fromMs, toMs } = ending(2);
    expect(round(sim.successRate(fromMs, toMs))).toBe(0.799);
    expect(sim.totals(fromMs, toMs).retriesSuppressed).toBeGreaterThan(0);
  });

  it("keeps success at the no-budget level with the ratio budget", () => {
    const { sim, fromMs, toMs } = ending(3);
    expect(round(sim.successRate(fromMs, toMs))).toBe(0.991);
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
