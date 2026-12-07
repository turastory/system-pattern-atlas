import { describe, expect, it } from "vitest";

import {
  DEFINITIONS,
  DEPLOY_CAUSED,
  EXAMPLE,
  INCIDENTS,
  LONG,
  quarter,
  QUARTERS,
  RESAMPLE,
  WITHOUT_LONG,
} from "@/entities/pattern/catalog/mttr/simulation";
import { minutes } from "@/entities/pattern/catalog/mttr/stage";
import { STORY } from "@/entities/pattern/catalog/mttr/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const pct = (share: number) => (share * 100).toFixed(1);

describe("mttr story", () => {
  it("shows every chapter's model results in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "timeline",
      "mean",
      "tail",
      "definitions",
      "quarters",
      "resample",
    ]);
  });

  it("says the numbers are model results and quotes them", () => {
    expect(text(0)).toContain("모든 수치는 모델 결과");
    expect(text(0)).toContain(`2년치 ${INCIDENTS}건`);
    expect(text(0)).toContain(
      `${minutes(EXAMPLE.detected)}분에 감지하고 ${minutes(EXAMPLE.acknowledged)}분에 확인`,
    );
    expect(text(0)).toContain(
      `${minutes(EXAMPLE.mitigated)}분에 완화하고 ${minutes(EXAMPLE.recovered)}분에 복구`,
    );
    const q3 = quarter("2026-Q3").summary;
    expect(text(1)).toContain(`장애 ${q3.n}건`);
    expect(text(1)).toContain(`평균은 ${minutes(q3.mean)}분, 중앙값은 ${minutes(q3.median)}분`);
    const long = quarter(LONG.quarter).summary;
    expect(LONG.quarter).toBe("2025-Q3");
    expect(LONG.recoveryMin / 60).toBeCloseTo(60.7, 1);
    expect(text(2)).toContain(`${minutes(WITHOUT_LONG.mean)}분에서 ${minutes(long.mean)}분`);
    expect(text(2)).toContain(`${minutes(WITHOUT_LONG.median)}분에서 ${minutes(long.median)}분`);
    const d = DEFINITIONS;
    expect(text(3)).toContain(
      `repair ${minutes(d.repair.mean)}분, respond ${minutes(d.respond.mean)}분, recovery ${minutes(d.recovery.mean)}분`,
    );
    expect(text(3)).toContain(`resolve 5,980.7분`);
    expect(d.resolve.mean).toBeCloseTo(5980.73, 2);
    expect(text(3)).toContain(
      `${DEPLOY_CAUSED}건만 세면 평균은 ${minutes(d.failed_deployment_recovery.mean)}분`,
    );
    const means = QUARTERS.map((q) => q.summary.mean);
    const others = QUARTERS.filter((q) => q.quarter !== LONG.quarter);
    expect(text(4)).toContain(
      `${minutes(Math.min(...means))}분에서 ${minutes(Math.max(...means))}분까지`,
    );
    expect(text(4)).toContain(
      `${minutes(Math.min(...others.map((q) => q.summary.mean)))}분에서 ${minutes(Math.max(...others.map((q) => q.summary.mean)))}분`,
    );
    expect(text(4)).toContain(
      `중앙값도 ${minutes(Math.min(...others.map((q) => q.summary.median)))}분에서 ${minutes(Math.max(...others.map((q) => q.summary.median)))}분`,
    );
    const ns = QUARTERS.map((q) => q.summary.n);
    expect(text(4)).toContain(`${Math.min(...ns)}건에서 ${Math.max(...ns)}건뿐`);
    const [n30, , , n1000] = RESAMPLE.mean;
    expect(Math.round(n30!.highPct)).toBe(69);
    expect(Math.round(-n30!.lowPct)).toBe(70);
    expect(Math.round(n1000!.highPct)).toBe(12);
    expect(text(5)).toContain(
      `30건에서는 ${pct(n30!.shareWorse)}%, 1,000건에서도 ${pct(n1000!.shareWorse)}%`,
    );
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("shows the same scenes and numbers in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain("every number is a model result");
    const long = quarter(LONG.quarter).summary;
    expect(text(2, "en")).toContain(
      `from ${minutes(WITHOUT_LONG.mean)} min to ${minutes(long.mean)} min`,
    );
    expect(text(3, "en")).toContain(`${minutes(DEFINITIONS.repair.mean)} min for repair`);
    const [n30, , , n1000] = RESAMPLE.mean;
    expect(text(5, "en")).toContain(
      `${pct(n30!.shareWorse)}% of the trials at 30 incidents and in ${pct(n1000!.shareWorse)}% even at 1,000`,
    );
  });
});
