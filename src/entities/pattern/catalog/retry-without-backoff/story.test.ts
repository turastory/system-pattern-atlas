import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/retry-without-backoff/recordedRuns";
import { grouped, seconds } from "@/entities/pattern/catalog/retry-without-backoff/stage";
import { STORY } from "@/entities/pattern/catalog/retry-without-backoff/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { runs, aws, config } = RECORDED;

describe("retry-without-backoff story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "blip",
      "now",
      "fixed",
      "jitter",
      "long",
    ]);
  });

  it("labels the numbers as a simulation and quotes the recorded runs", () => {
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`요청 ${grouped(runs.blip.succeeded)}개가 모두 완료`);
    expect(text(0)).toContain(`시도는 ${grouped(runs.blip.attempts)}번`);
    expect(text(0)).toContain(`${seconds(runs.blip.recoveredAtMs)}초에`);
    expect(text(1)).toContain(`최대 ${grouped(runs.now.peakPerSec)}번`);
    expect(text(1)).toContain(`약 ${Math.round(runs.now.peakPerSec / config.capacityPerSec)}배`);
    expect(text(1)).toContain(`${grouped(runs.now.wasted)}개를 모두 버렸습니다`);
    expect(text(1)).toContain(
      `${grouped(runs.now.succeeded)}개만 완료됐고, ${grouped(runs.now.gaveUp)}개는`,
    );
    expect(text(1)).toContain(`${grouped(runs.now.unfinished)}개는 끝나지 않았습니다`);
    expect(text(2)).toContain(`최대 ${grouped(runs.fixed.peakPerSec)}번`);
    expect(text(2)).toContain(
      `${grouped(runs.now.attempts)}번에서 ${grouped(runs.fixed.attempts)}번으로`,
    );
    expect(text(2)).toContain(`${grouped(runs.fixed.wasted)}개를 버렸습니다`);
    expect(text(2)).toContain(`요청 ${runs.fixed.succeeded}개만 완료`);
    expect(text(3)).toContain(`최대 ${grouped(runs.jitter.peakPerSec)}번`);
    expect(text(3)).toContain(`전체 시도는 ${grouped(runs.jitter.attempts)}번`);
    expect(text(3)).toContain(`${seconds(runs.jitter.recoveredAtMs)}초에 회복`);
    expect(text(3)).toContain(
      `${seconds(runs.jitter.recoveredAtMs - runs.jitter.outageMs[1])}초 더`,
    );
    expect(text(3)).toContain(`${grouped(runs.jitter.p99Ms)}ms`);
    expect(text(4)).toContain(`최대 ${grouped(runs.longJitter.peakPerSec)}번`);
    expect(text(4)).toContain(`전체 시도는 ${grouped(runs.longJitter.attempts)}번`);
    expect(text(4)).toContain(`${grouped(runs.longJitter.wasted)}개를 버렸고`);
    expect(text(4)).toContain(`완료는 ${runs.longJitter.succeeded}개`);
    expect(text(4)).toContain(`${aws.retriesUntilRefused}번 재시도`);
    expect(text(4)).toContain(`전체 시도는 ${grouped(runs.longQuota.attempts)}번`);
    expect(text(4)).toContain(`${seconds(runs.longQuota.recoveredAtMs)}초에 바로 회복`);
    expect(text(4)).toContain(`요청 ${runs.longQuota.refused}개가 재시도 없이`);
    expect(text(4)).toContain(`${RECORDED.policy.quotaTokens}토큰`);
    expect(text(4)).toContain(`${RECORDED.policy.retryCost}토큰`);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain(
      `all 3,000 requests completed in ${grouped(runs.blip.attempts)}`,
    );
    expect(text(1, "en")).toContain(`up to ${grouped(runs.now.peakPerSec)} a second`);
    expect(text(1, "en")).toContain(`only ${runs.now.succeeded} of 3,000`);
    expect(text(2, "en")).toContain(
      `from ${grouped(runs.now.attempts)} to ${grouped(runs.fixed.attempts)}`,
    );
    expect(text(3, "en")).toContain(`with ${grouped(runs.jitter.attempts)} in all`);
    expect(text(3, "en")).toContain(`recovered at ${seconds(runs.jitter.recoveredAtMs)} s`);
    expect(text(4, "en")).toContain(`attempts totaled ${grouped(runs.longQuota.attempts)}`);
    expect(text(4, "en")).toContain(`${runs.longQuota.refused} requests`);
    expect(text(4, "en")).toContain(`allowed ${aws.retriesUntilRefused} retries`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
