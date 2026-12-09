import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/leaky-abstractions/recordedRuns";
import { streamReport } from "@/entities/pattern/catalog/leaky-abstractions/simulation";
import { grouped, oneDecimal } from "@/entities/pattern/catalog/leaky-abstractions/stage";
import { STORY } from "@/entities/pattern/catalog/leaky-abstractions/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const [small, middle, large] = RECORDED.sums;

describe("leaky-abstractions story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "stream",
      "loss",
      "array",
      "sql",
      "summary",
    ]);
  });

  it("labels the model as a simulation and quotes it", () => {
    const lossy = streamReport(0.1);
    expect(text(0)).toContain("시뮬레이션");
    expect(text(0)).toContain(`재전송은 ${lossy.retransmissions}번`);
    expect(text(0)).toContain(`사본 ${lossy.duplicatesDropped}개`);
    expect(text(1)).toContain(
      `0%에서 ${streamReport(0).p99Ms}ms, 1%에서 ${streamReport(0.01).p99Ms}ms, 10%에서 ${lossy.p99Ms}ms`,
    );
    expect(text(1)).toContain(`${grouped(lossy.maxMs, 0)}ms가 걸렸습니다`);
    expect(text(1)).toContain(`${streamReport(0.2).acknowledged}개를 확인한 뒤`);
  });

  it("labels the recorded runs as local and quotes them", () => {
    expect(text(2)).toContain("로컬 실행");
    expect(text(2)).toContain(
      `1분 부하 평균이 시작할 때 ${RECORDED.loadBefore}, 끝날 때 ${RECORDED.loadAfter}`,
    );
    for (const sum of [small, middle, large])
      expect(text(2)).toContain(
        `${sum.n} x ${sum.n}(${oneDecimal(sum.mib).replace(".0", "")}MiB)에서 ${grouped(sum.rowsUs)}µs와 ${grouped(sum.columnsUs)}µs`,
      );
    expect(text(2)).toContain(`${large.ratio.toFixed(2)}배 차이`);
    expect(text(3)).toContain(`SQLite ${RECORDED.sqlite}`);
    expect(text(3)).toContain(`${RECORDED.sql.byCustomer.medianMs}ms`);
    expect(text(3)).toContain(`${RECORDED.sql.byCustomerPlus.medianMs}ms`);
    expect(text(3)).toContain(RECORDED.sql.byCustomerPlus.plan);
    expect(text(3)).toContain(`${RECORDED.sql.rows / RECORDED.sql.customers}행`);
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain("simulation");
    expect(text(2, "en")).toContain("local run");
    expect(text(2, "en")).toContain(`${grouped(large.columnsUs)} µs at 4096 by 4096`);
    expect(text(3, "en")).toContain(`${RECORDED.sql.byCustomerPlus.medianMs} ms`);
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
