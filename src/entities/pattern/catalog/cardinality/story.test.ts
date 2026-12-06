import { describe, expect, it } from "vitest";

import {
  BASE,
  CLASSIC,
  LIMIT,
  NATIVE,
  RAW,
  SAMPLE_LIMIT,
  TEMPLATE,
  USERS,
} from "@/entities/pattern/catalog/cardinality/simulation";
import { count, mb, ms, msOf } from "@/entities/pattern/catalog/cardinality/stage";
import { STORY } from "@/entities/pattern/catalog/cardinality/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("cardinality story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "series",
      "explode",
      "histogram",
      "template",
      "limit",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`시계열 ${BASE.requestsSeries}개로`);
    expect(text(0)).toContain(`head 시계열은 ${BASE.headSeries}개`);
    expect(text(1)).toContain(USERS.map((u) => `${count(u.headSeries)}개`).join(", "));
    const top = USERS.at(-1)!;
    expect(text(1)).toContain(`${mb(top.promRssBytes)}로 기준 ${mb(BASE.promRssBytes)}`);
    expect(text(1)).toContain(`${msOf(top.scrapeS)}가 걸렸습니다(기준 ${msOf(BASE.scrapeS)})`);
    expect(text(1)).toContain(`${ms(BASE.queryMs)}에서 ${ms(top.queryMs)}`);
    const classic = CLASSIC.find((r) => r.n === 10_000)!;
    const native = NATIVE.find((r) => r.n === 10_000)!;
    expect(text(2)).toContain(
      `${count(classic.durationSeries)}개, head 시계열은 ${count(classic.headSeries)}개`,
    );
    expect(text(2)).toContain(`메모리는 ${mb(classic.promRssBytes)}`);
    expect(text(2)).toContain(
      `${count(native.durationSeries)}개였고, head 시계열 ${count(native.headSeries)}개, 메모리 ${mb(native.promRssBytes)}`,
    );
    expect(text(2)).toContain(
      `${ms(classic.p99QueryMs!)}, 네이티브 히스토그램에서 ${ms(native.p99QueryMs!)}`,
    );
    expect(text(3)).toContain(
      `${count(RAW.headSeries)}개, 메모리는 ${mb(RAW.promRssBytes)}, 쿼리는 ${ms(RAW.queryMs)}`,
    );
    expect(text(3)).toContain(
      `${count(TEMPLATE.headSeries)}개, 메모리 ${mb(TEMPLATE.promRssBytes)}, 쿼리 ${ms(TEMPLATE.queryMs)}`,
    );
    expect(text(4)).toContain(`sample_limit ${SAMPLE_LIMIT}을`);
    expect(text(4)).toContain(
      `샘플이 ${count(LIMIT.samplesScraped)}개라 30초 동안 ${LIMIT.exceeded}번`,
    );
    expect(text(4)).toContain(
      `${count(LIMIT.headSeries)}개로, 기준 실행의 ${count(BASE.headSeries)}개`,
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
    expect(text(1, "en")).toContain(`${count(USERS.at(-1)!.headSeries)}`);
  });
});
