import { describe, expect, it } from "vitest";

import {
  replayScene,
  SCENES,
  STORY,
  type RetryScene,
} from "@/entities/pattern/catalog/retry/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const ending = (scene: RetryScene) => replayScene(scene, Infinity).sim;

describe("retry story", () => {
  it("plays the chapters in the order the text tells them", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      SCENES.noRetry,
      SCENES.retry,
      SCENES.retryPosts,
      SCENES.idempotentOnly,
      SCENES.budget,
      SCENES.breaker,
    ]);
  });

  it("fails 21 of 50 requests without retries and 5 of 50 with three attempts", () => {
    const once = ending(SCENES.noRetry).counters;
    expect([once.failed, once.requests]).toEqual([21, 50]);
    const thrice = ending(SCENES.retry).counters;
    expect([thrice.failed, thrice.requests]).toEqual([5, 50]);
    expect((thrice.attempts / thrice.requests).toFixed(1)).toBe("1.7");
  });

  it("applies 7 POSTs twice when POSTs are retried, and none when they aren't", () => {
    expect(ending(SCENES.retryPosts).counters.duplicates).toBe(7);
    const safe = ending(SCENES.idempotentOnly).counters;
    expect(safe.duplicates).toBe(0);
    expect(safe.stops["not-idempotent"]).toBe(7);
  });

  it("ends calls at the whole-call timeout with attempts left", () => {
    const sim = ending(SCENES.budget);
    const cut = sim.recent.filter((item) => item.result === "budget-exhausted");
    expect(sim.counters.stops["budget-exhausted"]).toBeGreaterThan(0);
    expect(sim.counters.stops["attempts-exhausted"]).toBe(0);
    expect(cut.every((item) => item.attempts < sim.params.config.maxAttempts)).toBe(true);
  });

  it("sends 11 attempts with the breaker and 167 without", () => {
    const sim = ending(SCENES.breaker);
    expect(sim.counters.attempts).toBe(11);
    expect(sim.breaker?.getState()).toBe("OPEN");
    const without = ending({
      ...SCENES.breaker,
      params: { ...SCENES.breaker.params, breaker: null },
    });
    expect(without.counters.attempts).toBe(167);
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
