import { describe, expect, it } from "vitest";

import { replayScene, SCENES, STORY } from "@/entities/pattern/catalog/exponential-backoff/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (scene: (typeof SCENES)[keyof typeof SCENES]) => replayScene(scene, Infinity);

describe("exponential backoff story", () => {
  it("plays the chapters in the order the text tells them", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      SCENES.fixed,
      SCENES.exponential,
      SCENES.uncapped,
      SCENES.capped,
    ]);
  });

  it("gives up 8 calls with a fixed wait and none with backoff, in the same outage", () => {
    expect(ending(SCENES.fixed).counters).toMatchObject({ attemptsWhileDown: 52, failed: 8 });
    expect(ending(SCENES.exponential).counters).toMatchObject({
      attemptsWhileDown: 32,
      failed: 0,
    });
  });

  it("keeps every waiting client waiting over 1.2 s after recovery without a cap", () => {
    const waits = ending(SCENES.uncapped).recoveryWaitsMs;
    expect(waits).toHaveLength(8);
    expect(Math.min(...waits)).toBeGreaterThan(1200);
  });

  it("keeps the longest wait after recovery near 0.4 s with maxBackoff 0.5s", () => {
    const longest = Math.max(...ending(SCENES.capped).recoveryWaitsMs);
    expect(longest).toBeGreaterThan(350);
    expect(longest).toBeLessThanOrEqual(450);
  });

  it("keeps the whole run's attempts for the rows", () => {
    const sim = ending(SCENES.uncapped);
    expect(sim.recentAttempts[0]?.at).toBeLessThan(500);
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
