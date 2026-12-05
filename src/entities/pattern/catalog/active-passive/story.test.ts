import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/active-passive/recordedRuns";
import { failoverOf, outcomeOf } from "@/entities/pattern/catalog/active-passive/simulation";
import { STORY } from "@/entities/pattern/catalog/active-passive/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const s = (ms: number) => (ms / 1000).toFixed(2);

describe("active-passive story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "lost-since-backup",
      "detected",
      "took-over",
      "only-cold-lost",
      "short-capacity",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const cold = failoverOf(RECORDED, "cold");
    const warm = failoverOf(RECORDED, "warm");
    const hot = failoverOf(RECORDED, "hot");
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`${s(cold.detectedAt)}초`);
    expect(ch1?.body[1]).toContain(`${s(cold.promotedAt)}초`);
    expect(ch1?.body[1]).toContain(`${cold.acked}건`);
    expect(ch1?.body[1]).toContain(`${cold.lost}건`);
    expect(ch2?.body[1]).toContain(`${s(hot.detectedAt)}초`);
    expect(ch3?.body[1]).toContain(`${s(hot.promotedAt)}초`);
    expect(ch3?.body[1]).toContain(`${s(hot.firstWriteAt)}초`);
    expect(ch3?.body[1]).toContain(`${hot.acked}건`);
    expect(ch4?.body[1]).toContain(`${cold.lost}건`);
    expect(ch5?.body[1]).toContain(`${warm.tpsAfter}건`);
    expect(ch5?.body[1]).toContain(`${warm.tpsBefore}건`);
    expect(ch5?.body[1]).toContain(`${hot.tpsAfter}건`);
    expect(STORY.en.chapters[4]?.body[1]).toContain(`${warm.tpsAfter} inserts`);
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
