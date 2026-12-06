import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cache-eviction/recordedRuns";
import {
  endStats,
  EVICTION_RUNS,
  percent,
  RUN,
  summaryRatio,
} from "@/entities/pattern/catalog/cache-eviction/simulation";
import { STORY } from "@/entities/pattern/catalog/cache-eviction/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const n = (value: number) => value.toLocaleString("en-US");

describe("cache-eviction story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "noeviction",
      "lru",
      "scanLru",
      "scanLfu",
      "volatileTtl",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`Redis ${RECORDED.images[0]!.version}`);
    const noeviction = endStats(RUN.noeviction);
    expect(text(0)).toContain(`${n(noeviction.refused)}번의 SET`);
    expect(text(0)).toContain(`적중률은 ${percent(summaryRatio(RUN.noeviction))}%`);
    expect(text(1)).toContain(`키 ${n(EVICTION_RUNS.lru.evicted)}개가 축출`);
    expect(text(1, "en")).toContain(`${percent(summaryRatio(RUN.lru))}%`);
    expect(text(1)).toContain(`noeviction의 ${percent(summaryRatio(RUN.noeviction))}%보다 낮지만`);
    const lru = EVICTION_RUNS.scanLru;
    const at = lru.scanBefore!;
    expect(text(2)).toContain(`직전 ${lru.hot!.before}개, 스캔 직후 ${lru.hot!.after}개`);
    expect(text(2)).toContain(`${percent(lru.windows[at - 1]!.ratio)}%에서`);
    expect(text(2)).toContain(`${percent(lru.windows[at]!.ratio)}%로 떨어졌고`);
    expect(text(2)).toContain(`${percent(lru.windows[at + 2]!.ratio)}%까지 올라왔습니다`);
    const lfu = EVICTION_RUNS.scanLfu;
    expect(text(3)).toContain(
      `${percent(lfu.windows[at - 1]!.ratio)}%에서 ${percent(lfu.windows[at]!.ratio)}%로`,
    );
    expect(text(3)).toContain(`allkeys-lfu의 적중률은 ${percent(summaryRatio(RUN.lfu))}%`);
    expect(text(4)).toContain(`${percent(summaryRatio(RUN.volatileTtl))}%`);
    expect(text(4)).toContain(`allkeys-random의 ${percent(summaryRatio(RUN.random))}%`);
    expect(text(4)).toContain(`SET ${n(endStats(RUN.volatileNoTtl).refused)}번이 거부`);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords).toHaveLength(STORY.ko.keywords.length);
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
