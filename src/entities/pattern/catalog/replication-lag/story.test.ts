import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/replication-lag/recordedRuns";
import {
  catchUpSeconds,
  outcomeOf,
  peakOf,
  seriesOf,
} from "@/entities/pattern/catalog/replication-lag/simulation";
import { STORY } from "@/entities/pattern/catalog/replication-lag/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("replication lag story", () => {
  it("ends each recorded case the way its chapter says", () => {
    expect(STORY.ko.chapters.map((chapter) => outcomeOf(RECORDED, chapter.scene))).toEqual([
      "caught-up",
      "measure-null",
      "lag-spike",
      "query-canceled",
      "dead-rows-kept",
      "lag-spike",
    ]);
  });

  it("quotes the recorded numbers", () => {
    const conflictPeak = peakOf(seriesOf(RECORDED, "postgresql/conflict/r1/replay_lag_ms"));
    expect(STORY.ko.chapters[3]?.body[1]).toContain(`${(conflictPeak / 1000).toFixed(1)}초`);
    const feedbackPeak = peakOf(seriesOf(RECORDED, "postgresql/feedback/r2/replay_lag_ms"));
    expect(STORY.ko.chapters[4]?.body[1]).toContain(`${feedbackPeak}ms`);
    const bigTxPeak = peakOf(seriesOf(RECORDED, "mysql/big-tx/replica/seconds_behind_source"));
    expect(STORY.ko.chapters[2]?.body[1]).toContain(`${bigTxPeak}까지`);
    for (const workers of ["1", "4", "16"] as const) {
      const seconds = catchUpSeconds(RECORDED, workers).toFixed(1);
      expect(STORY.ko.chapters[5]?.body[1]).toContain(`${seconds}초`);
      expect(STORY.en.chapters[5]?.body[1]).toContain(`${seconds} s`);
    }
    expect(STORY.ko.chapters[0]?.body[1]).toContain(
      `${RECORDED.values["postgresql/steady/primary/commits"]}번`,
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
