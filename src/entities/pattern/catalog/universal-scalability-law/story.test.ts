import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/universal-scalability-law/recordedRuns";
import {
  measuredPeak,
  series,
} from "@/entities/pattern/catalog/universal-scalability-law/simulation";
import {
  coefficient,
  oneDecimal,
  times,
} from "@/entities/pattern/catalog/universal-scalability-law/stage";
import { STORY } from "@/entities/pattern/catalog/universal-scalability-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { capacity, fitUsl } from "@/snippets/universal-scalability-law/usl";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const free = series("free");
const lock = series("lock");
const coherent = series("coherent");

describe("universal-scalability-law story", () => {
  it("plots every chapter's recorded series in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "free",
      "lock",
      "coherent",
      "extrapolate",
      "cause",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`부하 평균이 ${RECORDED.loadBefore}`);
    expect(text(0)).toContain(`10개에서 ${times(free.relative.at(-1)!)}배`);
    expect(Math.max(...free.spreadPct)).toBeGreaterThan(100);
    const lockTop = measuredPeak("lock");
    expect(text(1)).toContain(`${lockTop.n}개까지 ${times(lockTop.relative)}배`);
    expect(text(1)).toContain(
      `α ${coefficient(lock.amdahl.alpha, 2)}, 상한 ${oneDecimal(lock.amdahl.ceiling)}배, 평균 오차 ${oneDecimal(lock.amdahl.mapePct)}%`,
    );
    expect(text(1)).toContain(`${times(lockTop.relative)}배에서 ${times(lock.relative.at(-1)!)}배`);
    const top = measuredPeak("coherent");
    expect(text(2)).toContain(`${top.n}개에서 ${times(top.relative)}배`);
    expect(text(2)).toContain(`10개에서는 ${times(coherent.relative.at(-1)!)}배`);
    expect(text(2)).toContain(
      `α ${coefficient(coherent.usl.alpha, 3)}, β ${coefficient(coherent.usl.beta, 4)}, 정점 ${oneDecimal(coherent.usl.peak!)}개, 평균 오차 ${oneDecimal(coherent.usl.mapePct)}%`,
    );
    expect(text(2)).toContain(`오차가 ${oneDecimal(coherent.amdahl.mapePct)}%`);
    expect(text(2)).toContain(
      coherent.relative
        .slice(3, 6)
        .map((r) => `${times(r)}배`)
        .join(", "),
    );
    expect(text(3)).toContain(`α ${coefficient(lock.head.alpha, 3)}, β 0으로 정점이 없었습니다`);
    // The extrapolation uses the unrounded head fit (alpha 0.02805): the recorded alpha 0.028 gives 7.99.
    const headFit = fitUsl(
      lock.opsPerS.slice(0, 4).map((throughput, i) => ({ n: i + 1, throughput })),
    );
    expect(times(capacity(10, headFit))).toBe("7.98");
    expect(text(3)).toContain(
      `${times(capacity(10, headFit))}배지만 측정은 ${times(lock.relative.at(-1)!)}배`,
    );
    expect(text(3)).toContain(`최대 ${oneDecimal(lock.head.maxErrorLaterPct)}%`);
    expect(text(4)).toContain(`α 0, β ${coefficient(lock.usl.beta, 4)}`);
    expect(lock.usl.alpha).toBe(0);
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
    expect(text(2, "en")).toContain(`peak at ${oneDecimal(coherent.usl.peak!)}`);
    expect(text(3, "en")).toContain(`${oneDecimal(lock.head.maxErrorLaterPct)}%`);
  });
});
