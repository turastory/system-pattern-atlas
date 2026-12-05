import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/active-active/recordedRuns";
import {
  conflictRunOf,
  lbRunOf,
  outcomeOf,
  writeDoneAt,
} from "@/entities/pattern/catalog/active-active/simulation";
import { STORY } from "@/entities/pattern/catalog/active-active/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("active-active story", () => {
  it("ends each scene the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "balanced",
      "absorbed",
      "all-failed",
      "diverged",
      "converged",
      "slower-writes",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const slow = lbRunOf(RECORDED, 60);
    const fast = lbRunOf(RECORDED, 120);
    const conflict = conflictRunOf(RECORDED);
    const [, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    expect(ch2?.body[1]).toContain(`거절당한 ${slow.log.refusedB2}건`);
    expect(ch3?.body[0]).toContain(`${Math.round(fast.predicted * 100)}%`);
    expect(ch3?.body[0]).toContain(`${fast.log.timeoutsB1}번`);
    expect(ch3?.body[0]).toContain(`${fast.log.noLive}건`);
    expect(ch4?.body[2]).toContain(`${conflict.counter.a}로`);
    expect(ch5?.body[1]).toContain(`${conflict.home.keys.b}을 b에`);
    expect(ch5?.body[1]).toContain(`${conflict.counter.a}만`);
    expect(ch6?.body[1]).toContain(`${writeDoneAt("sync")}ms`);
    expect(STORY.en.chapters[3]?.body[2]).toContain(`ended at ${conflict.counter.a}`);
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
