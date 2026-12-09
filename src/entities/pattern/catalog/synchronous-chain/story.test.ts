import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/synchronous-chain/recordedRuns";
import { successRate } from "@/entities/pattern/catalog/synchronous-chain/simulation";
import { percent, twoDecimals } from "@/entities/pattern/catalog/synchronous-chain/stage";
import { STORY } from "@/entities/pattern/catalog/synchronous-chain/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { runs, expected } = RECORDED;
const ms = twoDecimals;

describe("synchronous-chain story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "one",
      "chain",
      "tail",
      "fanout",
      "async",
    ]);
  });

  it("labels the numbers as a simulation and quotes the recorded runs", () => {
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`${percent(successRate("chain", 1))}가 성공`);
    expect(text(0)).toContain(`p50)은 ${ms(runs.chain[1].p50Ms)}ms`);
    expect(text(0)).toContain(`p99)는 ${ms(runs.chain[1].p99Ms)}ms`);
    expect(text(1)).toContain(
      `${percent(successRate("chain", 2))}, ${percent(successRate("chain", 4))}, ${percent(successRate("chain", 8))}`,
    );
    expect(text(1)).toContain(
      `${percent(expected[2])}, ${percent(expected[4])}, ${percent(expected[8])}`,
    );
    expect(text(2)).toContain(
      `서비스 1개에 ${ms(runs.chain[1].p50Ms)}ms, 8개에 ${ms(runs.chain[8].p50Ms)}ms`,
    );
    expect(text(2)).toContain(
      `p99는 ${[1, 2, 4, 8].map((k) => `${ms(runs.chain[k as 1].p99Ms)}ms`).join(", ")}`,
    );
    expect(text(3)).toContain(
      `사슬 ${ms(runs.chain[8].p50Ms)}ms에서 팬아웃 ${ms(runs.fanout[8].p50Ms)}ms`,
    );
    expect(text(3)).toContain(`${ms(runs.chain[8].p99Ms)}ms에서 ${ms(runs.fanout[8].p99Ms)}ms`);
    expect(text(3)).toContain(`둘 다 ${percent(successRate("fanout", 8))}`);
    expect(percent(successRate("fanout", 8))).toBe(percent(successRate("chain", 8)));
    expect(text(4)).toContain(`응답 성공률은 ${percent(successRate("async", 8))}`);
    expect(text(4)).toContain(`응답 p99는 ${ms(runs.async[8].p99Ms)}ms`);
    expect(text(4)).toContain(`p99 ${ms(runs.async[8].lagP99Ms)}ms`);
    expect(text(4)).toContain(`${runs.async[8].retried}개 요청`);
    expect(text(4)).toContain(
      `최대 ${runs.async[8].maxLagMs.toLocaleString("en-US", { minimumFractionDigits: 2 })}ms`,
    );
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain(`${percent(successRate("chain", 1))} succeeded`);
    expect(text(1, "en")).toContain(
      `${percent(successRate("chain", 2))}, ${percent(successRate("chain", 4))} and ${percent(successRate("chain", 8))}`,
    );
    expect(text(2, "en")).toContain(
      `${ms(runs.chain[4].p99Ms)} ms and ${ms(runs.chain[8].p99Ms)} ms`,
    );
    expect(text(3, "en")).toContain(
      `from ${ms(runs.chain[8].p99Ms)} ms to ${ms(runs.fanout[8].p99Ms)} ms`,
    );
    expect(text(4, "en")).toContain(`${ms(runs.async[8].p99Ms)} ms answer p99`);
    expect(text(4, "en")).toContain(`${runs.async[8].retried} requests`);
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
