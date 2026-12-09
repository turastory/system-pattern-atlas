import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/fallacies-distributed/recordedRuns";
import { grouped, twoDecimals } from "@/entities/pattern/catalog/fallacies-distributed/stage";
import { STORY } from "@/entities/pattern/catalog/fallacies-distributed/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const n = (value: number) => value.toLocaleString("en-US");
const { runs, fetch } = RECORDED;

describe("fallacies-distributed story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "assume",
      "naive",
      "retry",
      "idempotent",
      "latency",
    ]);
  });

  it("labels the numbers as a simulation and quotes the recorded runs", () => {
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`${n(runs.assume.ok)}번 호출이 모두 완료`);
    expect(text(0)).toContain(`중앙값은 ${twoDecimals(runs.assume.p50Ms)}ms`);
    expect(text(1)).toContain(`${n(RECORDED.calls)}번 중 ${runs.naive.ok}번만 완료`);
    expect(text(1)).toContain(`${runs.naive.hung}번은 응답을 끝없이`);
    expect(text(1)).toContain(`그중 ${runs.naive.chargedNotOk}번은`);
    expect(text(2)).toContain(`시도는 ${n(runs.retry.attempts)}번`);
    expect(text(2)).toContain(
      `결제는 ${n(runs.retry.charges)}번으로, ${runs.retry.duplicates}번은`,
    );
    expect(text(2)).toContain(`최대 ${RECORDED.policy.maxAttempts}번까지 시도`);
    expect(text(3)).toContain(
      `결제가 ${n(runs.idempotent.charges)}번, 중복 결제가 ${runs.idempotent.duplicates}번`,
    );
    expect(text(3)).toContain(
      `${twoDecimals(runs.naive.p99Ms)}ms에서 ${twoDecimals(runs.idempotent.p99Ms)}ms로`,
    );
    expect(text(4)).toContain(
      `100번 호출에 ${twoDecimals(fetch.lan.chattyMs)}ms, 한 번 호출에 ${twoDecimals(fetch.lan.batchMs)}ms`,
    );
    expect(text(4)).toContain(`${grouped(fetch.wan.chattyMs)}ms와 ${grouped(fetch.wan.batchMs)}ms`);
    expect(text(4)).toContain(`${grouped(fetch.wan.allMs)}ms로`);
  });

  it("says the same numbers in English", () => {
    expect(text(1, "en")).toContain(`only ${runs.naive.ok} of 1,000 calls completed`);
    expect(text(2, "en")).toContain(
      `charged ${n(runs.retry.charges)} times: ${runs.retry.duplicates} calls`,
    );
    expect(text(3, "en")).toContain(
      `from ${twoDecimals(runs.naive.p99Ms)} ms to ${twoDecimals(runs.idempotent.p99Ms)} ms`,
    );
    expect(text(4, "en")).toContain(`took ${grouped(fetch.wan.allMs)} ms`);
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
