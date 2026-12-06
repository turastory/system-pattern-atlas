import { describe, expect, it } from "vitest";

import {
  BASELINE,
  CROSS,
  LATENCY_INCIDENT,
  PEAK,
  SATURATION,
  SPLIT,
  WINDOW,
} from "@/entities/pattern/catalog/golden-signals/simulation";
import { ms1, pct } from "@/entities/pattern/catalog/golden-signals/stage";
import { STORY } from "@/entities/pattern/catalog/golden-signals/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const thousands = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))/, ",");

describe("golden-signals story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "latency",
      "errors",
      "split",
      "traffic",
      "saturation",
      "matrix",
    ]);
  });

  it("says the run is local and quotes it", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`p99는 ${ms1(BASELINE.p99Ok)}`);
    expect(text(0)).toContain(
      `${CROSS.latency.latency}초 만에 임계값 100ms를 넘었고 최대 ${ms1(PEAK.latency.latency)}`,
    );
    expect(text(0)).toContain(`중앙값은 ${ms1(LATENCY_INCIDENT.p50Ok)}`);
    expect(text(1)).toContain(
      `${CROSS.errors.errors}초 만에 임계값 1%를 넘었고 최대 ${pct(PEAK.errors.errors)}`,
    );
    expect(text(1)).toContain(`최대 ${ms1(PEAK.errors.latency)}`);
    expect(text(1)).toContain(`${pct(BASELINE.utilization)}에서 15.8%`);
    expect(text(1)).toContain(`${ms1(BASELINE.avgAll)}에서 ${ms1(SPLIT.avgAll)}`);
    expect(text(2)).toContain(
      `전체 평균은 ${ms1(SPLIT.avgAll)}, 성공한 요청만의 평균은 ${ms1(SPLIT.avgOk)}, 실패한 요청의 중앙값은 ${ms1(SPLIT.p50Error)}`,
    );
    expect(text(2)).toContain(`${ms1(SPLIT.p50All)}로, 성공한 요청의 ${ms1(SPLIT.p50Ok)}`);
    expect(text(3)).toContain(`${CROSS.traffic.traffic}초 만에 임계값 초당 150건`);
    expect(text(3)).toContain(
      `최대 ${ms1(PEAK.traffic.latency)}, 오류는 0이었고, 포화도는 최대 ${pct(PEAK.traffic.saturation)}`,
    );
    const [a] = WINDOW.saturation;
    expect(text(4)).toContain(`포화도는 ${a + CROSS.saturation.saturation!}초에 80%`);
    expect(text(4)).toContain(`${a + CROSS.saturation.latency!}초에 100ms`);
    expect(text(4)).toContain(`최대 ${SATURATION.queuedPeak}건`);
    expect(text(4)).toContain(`최대 ${thousands(ms1(PEAK.saturation.latency))}`);
    expect(text(4)).toContain(`초당 ${PEAK.saturation.traffic.toFixed(1)}건`);
    expect(text(4)).toContain(`초당 ${Math.max(...SATURATION.sentPerSecond)}건`);
    expect(text(5)).toContain(
      `트래픽이 ${CROSS.saturation.traffic}초, 포화도가 ${CROSS.saturation.saturation}초, 지연이 ${CROSS.saturation.latency}초`,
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
    expect(text(2, "en")).toContain(
      `mean of successful requests ${ms1(SPLIT.avgOk).replace("ms", " ms")}`,
    );
  });
});
