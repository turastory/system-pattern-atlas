import { describe, expect, it } from "vitest";

import {
  CLIENT,
  READING,
  ROUTES,
  SERIES,
  SERIES_COUNT,
} from "@/entities/pattern/catalog/red-method/simulation";
import { ms, pct } from "@/entities/pattern/catalog/red-method/stage";
import { STORY } from "@/entities/pattern/catalog/red-method/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ms1 = (seconds: number) => `${(seconds * 1000).toFixed(1)}ms`;

describe("red-method story", () => {
  it("plays every chapter's view of the run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "cpu",
      "rate",
      "errors",
      "duration",
      "queue",
    ]);
  });

  it("says the run is local and quotes it", () => {
    const cpu = SERIES.cpu.filter((s) => s.ms >= 20_000).map((s) => s.value);
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`${pct(Math.min(...cpu))}에서 ${pct(Math.max(...cpu))} 사이`);
    const failed = ROUTES.reduce((sum, r) => sum + CLIENT[r].failed, 0);
    expect(text(0)).toContain(`실패 응답 ${failed}건`);
    expect(text(2)).toContain(
      `5xx 비율은 ${pct(READING.search_errors.route["/api/search"].errorRatio)}`,
    );
    expect(text(2)).toContain(`합친 비율은 ${pct(READING.search_errors.allErrorRatio)}`);
    const cart = READING.cart_slow.route["/api/cart"];
    expect(text(3)).toContain(
      `p99는 ${ms(cart.p99)}로, 정상일 때의 ${ms(READING.baseline.route["/api/cart"].p99)}`,
    );
    expect(text(3)).toContain(`중앙값은 ${ms(cart.p50)}`);
    expect(text(3)).toContain(
      `${ms1(READING.baseline.route["/api/cart"].avg)}에서 ${ms1(cart.avg)}`,
    );
    expect(text(3)).toContain(`합친 p99는 ${ms(READING.cart_slow.allP99)}`);
    expect(text(3)).toContain(`시계열 ${SERIES_COUNT.durationBuckets}개`);
    const w = READING.workers_slow;
    expect(text(4)).toContain(`큐에는 ${w.queue}건`);
    expect(text(4)).toContain(`${Math.round(w.jobsDone)}건이 처리`);
    expect(text(4)).toContain(
      `오류 ${pct(w.route["/api/checkout"].errorRatio)}, p99 ${ms(w.route["/api/checkout"].p99)}`,
    );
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
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain("local run");
    expect(text(3, "en")).toContain(
      `cart's p99 was ${ms(READING.cart_slow.route["/api/cart"].p99).replace("ms", " ms")}`,
    );
    expect(text(4, "en")).toContain(`queue held ${READING.workers_slow.queue} jobs`);
  });
});
