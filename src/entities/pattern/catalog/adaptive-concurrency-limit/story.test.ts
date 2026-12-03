import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/adaptive-concurrency-limit/copy";
import { outcome } from "@/entities/pattern/catalog/adaptive-concurrency-limit/stage";
import {
  sceneRuns,
  SCENES,
  STORY,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("adaptive concurrency limit story", () => {
  it("doubles p90 latency with a fixed limit of 36 once the workers halve", () => {
    const [run] = sceneRuns(SCENES.fixed);
    expect(run?.summary(1000, 2000).rejectedRps).toBe(160);
    expect(run?.summary(1000, 2000).p90).toBe(65);
    expect(run?.at(3000).queued).toBe(20);
    expect(outcome(COPY.ko, SCENES.fixed, sceneRuns(SCENES.fixed))).toBe("고정 p90 135ms, 320/s");
  });

  it("swings AIMD between 20 and 193 and keeps p90 past the 150 ms timeout", () => {
    const [run] = sceneRuns(SCENES.aimd);
    expect(run?.limitRange(500, 2000)).toEqual({ min: 20, max: 193 });
    expect(run?.summary(500, 2000).p90).toBe(180);
    expect(outcome(COPY.ko, SCENES.aimd, sceneRuns(SCENES.aimd))).toBe("AIMD p90 249ms, 320/s");
  });

  it("brings the gradient limit from about 40 to 18 to 24 with p90 at 86 ms", () => {
    const [run] = sceneRuns(SCENES.gradient);
    expect(run?.limitRange(1000, 2000)).toEqual({ min: 39, max: 41 });
    expect(run?.summary(1000, 2000).p90).toBe(70);
    expect(run?.limitRange(2500, 4500)).toEqual({ min: 18, max: 24 });
    expect(outcome(COPY.ko, SCENES.gradient, sceneRuns(SCENES.gradient))).toBe(
      "gradient p90 86ms, 320/s",
    );
  });

  it("pins a stale minRTT at 8 and 80/s; measuring again brings back 314/s", () => {
    const [stale, probe] = sceneRuns(SCENES.probe);
    expect(stale?.limitRange(2000, 5000)).toEqual({ min: 8, max: 8 });
    expect(stale?.summary(3000, 4000).doneRps).toBe(80);
    expect(probe?.limitRange(3000, 4000)).toEqual({ min: 29, max: 47 });
    expect(probe?.limitRange(2000, 2300).min).toBe(4);
    expect(probe?.limitRange(4100, 4300).min).toBeLessThan(10);
    expect(outcome(COPY.ko, SCENES.probe, sceneRuns(SCENES.probe))).toBe(
      "그대로 p90 100ms, 80/s, 다시 재기 p90 171ms, 314/s",
    );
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
