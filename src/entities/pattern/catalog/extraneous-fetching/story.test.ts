import { describe, expect, it } from "vitest";

import { RECORDED, ratios } from "@/entities/pattern/catalog/extraneous-fetching/recordedRuns";
import { grouped, ratioText } from "@/entities/pattern/catalog/extraneous-fetching/stage";
import { STORY } from "@/entities/pattern/catalog/extraneous-fetching/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const { names, total, data } = RECORDED;

describe("extraneous-fetching story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "filter",
      "aggregate",
      "fix",
      "covering",
      "summary",
    ]);
  });

  it("labels the recorded runs as local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`SQLite ${RECORDED.sqlite}`);
    expect(text(0)).toContain(`상품 ${grouped(data.products)}개를 ${data.categories}개 분류`);
    expect(text(0)).toContain(
      `${grouped(names.onClient.rows)}행, ${grouped(names.onClient.bytes)}바이트를 돌려줬고 ${names.onClient.medianMs}ms`,
    );
    expect(text(0)).toContain(`JSON으로 ${grouped(names.onClient.jsonBytes)}바이트`);
    expect(text(1)).toContain(
      `${grouped(total.onClient.rows)}행, ${grouped(total.onClient.bytes)}바이트를 돌려줬고 ${total.onClient.medianMs}ms`,
    );
    expect(text(1)).toContain(`응답 JSON은 ${total.onClient.jsonBytes}바이트`);
    expect(text(2)).toContain(
      `${names.inCategory.rows}행, ${grouped(names.inCategory.bytes)}바이트를 돌려줬고 ${names.inCategory.medianMs}ms`,
    );
    expect(text(2)).toContain(`1행, 8바이트에 ${total.inDatabase.medianMs}ms`);
    expect(text(3)).toContain(`USING COVERING INDEX였고 ${names.inCategory.medianMs}ms`);
    expect(text(3)).toContain(
      `${grouped(names.allColumns.bytes)}바이트, ${names.allColumns.medianMs}ms`,
    );
    const [filter, columns] = ratios();
    expect(text(4)).toContain(
      `바이트로 ${ratioText(filter.bytes)}배, 시간으로 ${ratioText(filter.time)}배`,
    );
    expect(text(4)).toContain(`시간으로 ${ratioText(columns.time)}배`);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(
      `${grouped(names.onClient.bytes)} bytes in ${names.onClient.medianMs} ms`,
    );
    expect(text(1, "en")).toContain(
      `${grouped(total.onClient.bytes)} bytes in ${total.onClient.medianMs} ms`,
    );
    expect(text(2, "en")).toContain(
      `${grouped(names.inCategory.bytes)} bytes in ${names.inCategory.medianMs} ms`,
    );
    expect(text(3, "en")).toContain(
      `${grouped(names.allColumns.bytes)} bytes and ${names.allColumns.medianMs} ms`,
    );
    expect(text(4, "en")).toContain(`${ratioText(ratios()[0].bytes)} times the bytes`);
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
