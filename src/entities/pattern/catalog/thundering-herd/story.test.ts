import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/thundering-herd/copy";
import { statusAt } from "@/entities/pattern/catalog/thundering-herd/HerdScene";
import { ELAPSE_MS } from "@/entities/pattern/catalog/thundering-herd/simulation";
import { finalTotals, replay, sameDelays } from "@/entities/pattern/catalog/thundering-herd/stage";
import { STORY } from "@/entities/pattern/catalog/thundering-herd/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const sceneOf = (index: number) => {
  const chapter = STORY.ko.chapters[index];
  if (!chapter) throw new Error(`no chapter ${index}`);
  return chapter.scene;
};

const totalsOf = (index: number) => finalTotals(sceneOf(index).params, sceneOf(index).hour);

describe("thundering herd story", () => {
  it("ends each run with the 503s its chapter describes", () => {
    expect(STORY.ko.chapters.map((_, index) => totalsOf(index).rejected)).toEqual([
      20, 160, 62, 0, 0,
    ]);
  });

  it("finishes every run before its scene stops and shows the outcome", () => {
    STORY.ko.chapters.forEach((chapter, index) => {
      const sim = replay(chapter.scene.params, chapter.scene.runMs, chapter.scene.hour);
      expect(sim.finished()).toBe(true);
      expect(statusAt(chapter.scene, chapter.scene.runMs, COPY.ko).tone).toBe(
        totalsOf(index).rejected > 0 ? "fail" : "on",
      );
    });
    expect(statusAt(sceneOf(0), 0, COPY.en).text).toBe("before the hour");
  });

  it("serves 40 of 60 within 2 s, and ends 200 calls 2 s after the hour", () => {
    expect(totalsOf(0).served).toBe(40);
    expect(totalsOf(0).maxLatencyMs).toBe(2000);
    expect(totalsOf(1).doneAt - ELAPSE_MS).toBe(2000);
  });

  it("drops the peak to 46 a second with a 5 s window, and succeeds at 10.3 s with 10 s", () => {
    expect(totalsOf(2).peakPerSecond).toBe(46);
    expect(totalsOf(3).doneAt - ELAPSE_MS).toBe(10_300);
  });

  it("gives every host last hour's delay only with FixedRandomDelay", () => {
    const delays = (index: number, hour: number) =>
      replay(sceneOf(index).params, 0, hour).hosts.map((host) => host.sendAt);
    const fixed = sceneOf(4);
    expect(fixed.compare).toBe(true);
    expect(sameDelays(delays(4, fixed.hour - 1), replay(fixed.params, 0, fixed.hour).hosts)).toBe(
      200,
    );
    expect(sameDelays(delays(3, 1), replay(sceneOf(3).params, 0, 2).hosts)).toBe(0);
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
