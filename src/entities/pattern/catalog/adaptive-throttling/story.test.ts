import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/adaptive-throttling/copy";
import {
  BACKEND,
  RECOVERY,
  REJECT_COST,
  SHORT_WINDOW,
  SURGE,
  ThrottleRun,
} from "@/entities/pattern/catalog/adaptive-throttling/simulation";
import { outcome } from "@/entities/pattern/catalog/adaptive-throttling/stage";
import { sceneRuns, SCENES, STORY } from "@/entities/pattern/catalog/adaptive-throttling/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("adaptive throttling story", () => {
  it("leaves the backend 34 accepts a second while it rejects 267", () => {
    expect(outcome(COPY.ko, SCENES.none, sceneRuns(SCENES.none))).toBe(
      "스로틀링 없음: 처리 34, 거절 267",
    );
  });

  it("drops 144 at the client with K = 2, so the backend accepts 82 and rejects 75", () => {
    const [, k2] = sceneRuns(SCENES.throttle);
    expect(k2?.rates(3000, 5000)).toEqual({
      attempted: 300,
      local: 144,
      accepted: 82,
      rejected: 75,
    });
    expect(outcome(COPY.ko, SCENES.throttle, sceneRuns(SCENES.throttle))).toBe(
      "스로틀링 없음: 처리 34, 거절 267, K = 2: 처리 82, 거절 75",
    );
  });

  it("cuts backend rejections to 2 a second with K = 1.1", () => {
    expect(outcome(COPY.ko, SCENES.k, sceneRuns(SCENES.k))).toBe(
      "K = 2: 처리 82, 거절 75, K = 1.1: 처리 98, 거절 2",
    );
  });

  it("recovers in 1.28 s with K = 2; K = 1.1 is still at 98/s 3.5 s later", () => {
    expect(outcome(COPY.ko, SCENES.recovery, sceneRuns(SCENES.recovery))).toBe(
      "K = 2: 1.28초 만에 회복, K = 1.1: 아직 98/s",
    );
  });

  it("keeps K = 2 steady across seeds 1 to 12, while K = 1.1 collapses at seeds 3 and 12", () => {
    const steady = (k: number, seed: number) =>
      new ThrottleRun({
        load: SURGE,
        backend: BACKEND,
        rejectCost: REJECT_COST,
        throttle: { k, ...SHORT_WINDOW },
        runMs: 5000,
        seed,
      }).rates(3000, 5000).accepted;
    for (let seed = 1; seed <= 12; seed += 1) {
      expect(steady(2, seed)).toBeGreaterThanOrEqual(79);
      expect(steady(2, seed)).toBeLessThanOrEqual(85);
      if (seed === 3 || seed === 12) expect(steady(1.1, seed)).toBeLessThanOrEqual(20);
      else expect(steady(1.1, seed)).toBeGreaterThan(90);
    }
  });

  it("recovers within 1.5 s with K = 2 at every seed from 1 to 12, never within 3.5 s with K = 1.1", () => {
    const recovery = (k: number, seed: number) =>
      new ThrottleRun({
        load: SURGE,
        backend: RECOVERY,
        rejectCost: REJECT_COST,
        throttle: { k, ...SHORT_WINDOW },
        runMs: 6500,
        seed,
      }).reachedAt(3000, 300, 0.95);
    for (let seed = 1; seed <= 12; seed += 1) {
      expect(recovery(2, seed)! - 3000).toBeLessThanOrEqual(1500);
      expect(recovery(1.1, seed)).toBeUndefined();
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
