import { describe, expect, it } from "vitest";

import { COUNTER, DIST, SERIES, SPIKE } from "@/entities/pattern/catalog/metric-types/simulation";
import { count, ms1 } from "@/entities/pattern/catalog/metric-types/stage";
import { STORY } from "@/entities/pattern/catalog/metric-types/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("metric-types story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "gauge",
      "counter",
      "summary",
      "histogram",
      "buckets",
      "native",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `${COUNTER.bursts.length}번 가운데 게이지에 잡힌 것은 ${COUNTER.burstsSeen.length}번`,
    );
    expect(text(0)).toContain(
      `${count(COUNTER.gaugeEstimate)}건으로, 실제로 처리한 ${count(COUNTER.ok)}건`,
    );
    expect(text(1)).toContain(`${count(COUNTER.adjusted)}건이었고`);
    expect(text(1)).toContain(`${count(COUNTER.naive)}건만`);
    expect(text(1)).toContain(
      `${COUNTER.increase.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}건`,
    );
    expect(text(1)).toContain(`${COUNTER.lost}건을 더 처리`);
    expect(text(2)).toContain(
      `a ${ms1(DIST.instanceSummary.a.p99)}, b ${ms1(DIST.instanceSummary.b.p99)}, c ${ms1(DIST.instanceSummary.c.p99)}`,
    );
    expect(text(2)).toContain(
      `${ms1(DIST.instanceTrue.a.p99)}, ${ms1(DIST.instanceTrue.b.p99)}, ${ms1(DIST.instanceTrue.c.p99)}`,
    );
    expect(text(2)).toContain(`평균하면 ${ms1(DIST.summaryAvg.p99)}`);
    expect(text(2)).toContain(`실제 p99는 ${ms1(DIST.allTrue.p99)}`);
    expect(text(3)).toContain(`p99는 ${ms1(DIST.fine.p99)}로 실제 ${ms1(DIST.allTrue.p99)}`);
    expect(text(3)).toContain(`p99는 ${ms1(DIST.coarse.p99)}`);
    expect(text(4)).toContain(
      `실제 p99는 ${ms1(SPIKE.true.p99)}인데 histogram_quantile()은 ${ms1(SPIKE.coarse.p99)}를, 10ms 버킷은 ${ms1(SPIKE.fine.p99)}`,
    );
    expect(text(4)).toContain(`시계열 ${SERIES.coarse}개, 10ms 버킷은 ${SERIES.fine}개`);
    expect(text(5)).toContain(
      `p99는 ${ms1(SPIKE.native.p99)}, 세 인스턴스를 합친 p99는 ${ms1(DIST.native.p99)}`,
    );
    expect(text(5)).toContain(`요약도 ${ms1(SPIKE.summary.p99)}`);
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
    expect(text(2, "en")).toContain(
      `all 30,000 requests was ${ms1(DIST.allTrue.p99).replace("ms", " ms")}`,
    );
  });
});
