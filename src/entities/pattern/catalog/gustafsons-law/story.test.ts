import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/gustafsons-law/recordedRuns";
import {
  FIXED,
  SAME_JOB_WORKERS,
  SCALED,
  WORKERS,
} from "@/entities/pattern/catalog/gustafsons-law/simulation";
import { oneDecimal, percent, twoDecimals } from "@/entities/pattern/catalog/gustafsons-law/stage";
import { STORY } from "@/entities/pattern/catalog/gustafsons-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const list = (values: readonly number[], unit: string) =>
  values
    .slice(1)
    .map((v) => `${twoDecimals(v)}${unit}`)
    .join(", ");
const last = WORKERS.length - 1;
const six = WORKERS.indexOf(SAME_JOB_WORKERS);

describe("gustafsons-law story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "fixed",
      "scaled",
      "law",
      "same-job",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`부하 평균이 ${RECORDED.loadBefore}에서 ${RECORDED.loadAfter}`);
    expect(text(0)).toContain(`xorshift ${RECORDED.job.unitRounds.toLocaleString("en-US")}번`);
    expect(text(0)).toContain(`단위 ${RECORDED.job.unitsPerWorker}개`);
    expect(text(0)).toContain(`시간의 ${percent(FIXED.serialFraction)}%`);
    expect(text(0)).toContain(list(FIXED.speedup, "배"));
    expect(text(0)).toContain(`8개에서 ${twoDecimals(FIXED.amdahl[last]!)}배를 예측`);
    expect(text(0)).toContain(`${oneDecimal(FIXED.amdahlCeiling)}배를 넘지`);
    expect(text(1)).toContain(SCALED.wallNMs.map((v) => `${twoDecimals(v)}ms`).join(", "));
    expect(text(1)).toContain(`${twoDecimals(SCALED.wallOneMs[last]!)}ms가 걸렸습니다`);
    expect(text(2)).toContain(list(SCALED.speedup, "배"));
    expect(text(2)).toContain(list(SCALED.gustafson, "배"));
    expect(text(2)).toContain(
      `6개까지 오차가 ${oneDecimal(Math.max(...SCALED.gustafsonErrorPct.slice(0, 4)))}% 이하`,
    );
    expect(text(2)).toContain(`오차가 ${oneDecimal(SCALED.gustafsonErrorPct[last]!)}%`);
    expect(text(2)).toContain(
      `${twoDecimals(FIXED.speedup[last]!)}배와 ${twoDecimals(SCALED.speedup[last]!)}배`,
    );
    expect(text(3)).toContain(
      `${twoDecimals(SCALED.wallNMs[six]!)}ms 중 직렬 단계가 ${percent(SCALED.serialFractionN[six]!)}%`,
    );
    expect(text(3)).toContain(
      `${twoDecimals(SCALED.wallOneMs[six]!)}ms 중 ${percent(SCALED.serialFractionOneMeasured[six]!)}%`,
    );
    expect(text(3)).toContain(`${percent(SCALED.serialFractionOneConverted[six]!)}%를 주고`);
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
    expect(text(2, "en")).toContain(`error was ${oneDecimal(SCALED.gustafsonErrorPct[last]!)}%`);
  });
});
