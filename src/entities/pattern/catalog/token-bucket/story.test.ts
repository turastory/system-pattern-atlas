import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/token-bucket/copy";
import { outcome } from "@/entities/pattern/catalog/token-bucket/stage";
import { sceneRuns, SCENES, STORY } from "@/entities/pattern/catalog/token-bucket/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("token bucket story", () => {
  it("passes 10 of the 15-request burst on saved tokens, then 5 per second", () => {
    const [run] = sceneRuns(SCENES.bucket);
    expect(run?.tally(1600, 1800)).toEqual({ sent: 15, allowed: 10 });
    expect(run?.tally(3000, 4000)).toEqual({ sent: 8, allowed: 5 });
    expect(outcome(COPY.ko, SCENES.bucket, sceneRuns(SCENES.bucket))).toBe("통과: 몰림 10/15");
  });

  it("rejects 12 of 16 clumped requests with burstLimit 1, none with burstLimit 10", () => {
    const [small, large] = sceneRuns(SCENES.size);
    expect(small?.tally(0, 4000)).toEqual({ sent: 16, allowed: 4 });
    expect(large?.tally(0, 4000)).toEqual({ sent: 16, allowed: 16 });
  });

  it("passes 5 a second in a 400 ms clump on a timer, 200 ms apart when refilled continuously", () => {
    const [timer, continuous] = sceneRuns(SCENES.refill);
    expect(timer?.started(3000, 4000).map((a) => a.startAt)).toEqual([
      3000, 3100, 3200, 3300, 3400,
    ]);
    expect(continuous?.started(3000, 4000).map((a) => a.startAt)).toEqual([
      3000, 3200, 3400, 3600, 3800,
    ]);
    expect(outcome(COPY.ko, SCENES.refill, sceneRuns(SCENES.refill))).toBe(
      "통과: 타이머 5건이 400ms에, 연속 5건이 800ms에",
    );
  });

  it("passes 5 of 15 when rejecting and 10 when waiting up to 1 s, the longest wait 0.91 s", () => {
    const [reject, wait] = sceneRuns(SCENES.wait);
    expect(reject?.tally(1000, 1200)).toEqual({ sent: 15, allowed: 5 });
    expect(wait?.tally(1000, 1200)).toEqual({ sent: 15, allowed: 10 });
    expect(outcome(COPY.ko, SCENES.wait, sceneRuns(SCENES.wait))).toBe(
      "통과: 거절 5/15, 대기 10/15, 최대 대기 0.91s",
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
