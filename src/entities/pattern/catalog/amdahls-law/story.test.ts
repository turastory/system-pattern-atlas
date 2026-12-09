import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/amdahls-law/recordedRuns";
import {
  curve,
  fitOf,
  outcomeOf,
  runAt,
  runsOf,
  scaledSpeedup,
} from "@/entities/pattern/catalog/amdahls-law/simulation";
import { STORY } from "@/entities/pattern/catalog/amdahls-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { speedup } from "@/snippets/amdahls-law/amdahl";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const times = (values: readonly number[]) => values.map((v) => `${v.toFixed(2)}배`).join(", ");
const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const at = (fraction: "0.00" | "0.05" | "0.20" | "0.50", cpu: number) => runAt(fraction, cpu)!;

describe("amdahls-law story", () => {
  it("draws the model and then the recorded runs, in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "curves",
      "fit",
      "returns",
      "flatten",
      "scaled",
    ]);
  });

  it("quotes the model curves", () => {
    expect(text(0)).toContain(
      `${curve(0.05).at(-1)!.speedup.toFixed(2)}배, 20%이면 ${curve(0.2).at(-1)!.speedup.toFixed(2)}배, 50%이면 ${curve(0.5).at(-1)!.speedup.toFixed(2)}배`,
    );
    expect(text(0)).toContain(`약 ${Math.round(speedup(0.01, 1024))}배`);
    expect(text(4)).toContain(
      `${speedup(0.05, 16).toFixed(2)}배, 확장 속도 향상은 ${scaledSpeedup(0.05, 16).toFixed(2)}배`,
    );
  });

  it("says the runs are local and quotes them", () => {
    expect(text(1)).toContain("로컬 실행");
    expect(text(1)).toContain(
      `부하 평균이 ${RECORDED.loadBefore.split(" ")[0]}에서 ${RECORDED.loadAfter.split(" ")[0]}`,
    );
    const fit = fitOf("0.05");
    expect(text(1)).toContain(`실행 시간의 ${pct(fit.share)}`);
    expect(text(1)).toContain(
      `오차가 ${Math.max(...[2, 4].map((n) => Math.abs((at("0.05", n).speedup - at("0.05", n).predShare) / at("0.05", n).predShare) * 100)).toFixed(1)}% 이내`,
    );
    const eight = at("0.05", 8);
    expect(text(1)).toContain(
      `예측 ${eight.predShare.toFixed(2)}배에 측정 ${eight.speedup.toFixed(2)}배로`,
    );
    expect(text(1)).toContain(
      `${Math.abs(((eight.speedup - eight.predShare) / eight.predShare) * 100).toFixed(1)}% 낮았`,
    );
    // Three decimals as recorded: 2.455 is itself rounded from 2.4547, so two decimals would round twice.
    expect(text(1)).toContain(
      [2, 4, 8].map((n) => `${at("0.05", n).speedup.toFixed(3)}배`).join(", "),
    );
    expect(text(1)).toContain(`s는 ${fit.fitS}였고`);
    expect(text(1)).toContain(`상한은 ${(1 / fit.fitS).toFixed(1)}배`);

    const twenty = runsOf("0.20").filter((run) => run.cpu > 1);
    expect(text(2)).toContain(`실행 시간의 ${pct(fitOf("0.20").share)}`);
    expect(text(2)).toContain(times(twenty.map((run) => run.speedup)));
    expect(text(2)).toContain(
      `${(at("0.20", 8).speedup - at("0.20", 4).speedup).toFixed(2)}배였습니다`,
    );
    for (const n of [4, 8, 14]) expect(text(2)).toContain(pct(at("0.20", n).speedup / n));
    expect(text(2)).toContain(
      `s는 ${fitOf("0.20").fitS}로 상한 ${(1 / fitOf("0.20").fitS).toFixed(2)}배`,
    );
    const above = [10, 12, 14].map((n) => at("0.20", n).errFitPct);
    expect(text(2)).toContain(
      `${Math.min(...above).toFixed(1)}%에서 ${Math.max(...above).toFixed(1)}% 높았`,
    );
    expect(text(2)).toContain(`${at("0.50", 14).speedup.toFixed(2)}배였습니다`);

    expect(text(3)).toContain(times([2, 4, 8].map((n) => at("0.00", n).speedup)));
    expect(text(3)).toContain(times([10, 12, 14].map((n) => at("0.00", n).speedup)));
    expect(text(3)).toContain(`s는 ${fitOf("0.00").fitS}이었`);
    expect(text(3)).toContain(
      `성능 코어 ${RECORDED.perfCores}개와 효율 코어 ${RECORDED.efficiencyCores}개`,
    );
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).toBe("expected");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and key terms in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(1, "en")).toContain("local runs");
    expect(text(1, "en")).toContain(`s was ${fitOf("0.05").fitS}`);
    expect(text(3, "en")).toContain(`s fitted on 2, 4 and 8 CPUs was ${fitOf("0.00").fitS}`);
  });
});
