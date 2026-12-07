import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/burn-rate-alert/copy";
import {
  CASE,
  OUTCOME,
  STEADY_RATIO_24H,
} from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import { pct } from "@/entities/pattern/catalog/burn-rate-alert/stage";
import { STORY } from "@/entities/pattern/catalog/burn-rate-alert/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ko = COPY.ko.duration;
const en = COPY.en.duration;

describe("burn-rate-alert story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "threshold",
      "single",
      "leak",
      "multiwindow",
      "matrix",
    ]);
  });

  it("says the run is local and quotes it", () => {
    const t = OUTCOME.threshold;
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`24시간 오류율은 ${pct(STEADY_RATIO_24H, 4)}`);
    expect(text(0)).toContain(`${t.steady.episodes}번`);
    expect(text(0)).toContain(ko(t.steady.firingS));
    expect(text(0)).toContain(`${ko(t.spike.firingS)} 동안`);
    expect(text(0)).toContain(pct(CASE.spike.budgetSpent));
    const single = OUTCOME.single;
    expect(text(1)).toContain(`${ko(single.sharp.detectS!)} 만에`);
    expect(text(1)).toContain(pct(single.sharp.budgetAtDetect!));
    expect(text(1)).toContain(`${ko(single.sharp.resetS!)} 동안`);
    expect(text(1)).toContain(`예산 ${pct(CASE.leak.budgetSpent)}`);
    const multi = OUTCOME.multiburn;
    expect(text(2)).toContain(`${ko(multi.leak.detectS!)} 뒤`);
    expect(text(2)).toContain(pct(multi.leak.budgetAtDetect!));
    expect(text(2)).toContain(ko(multi.leak.resetS!));
    expect(text(2)).toContain(ko(multi.sharp.resetS!));
    expect(text(3)).toContain(`${ko(OUTCOME.fastpair.sharp.resetS!)} 뒤`);
    expect(text(3)).toContain(`${ko(OUTCOME.multiwindow.sharp.resetS!)} 뒤`);
    expect(text(3)).toContain(`예산 ${pct(CASE.sharp.budgetSpent)}`);
    expect(text(3)).toContain(`${ko(OUTCOME.multiwindow.leak.resetS!)} 뒤`);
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
    expect(text(1, "en")).toContain(en(OUTCOME.single.sharp.detectS!));
    expect(text(2, "en")).toContain(en(OUTCOME.multiburn.sharp.resetS!));
    expect(text(3, "en")).toContain(en(OUTCOME.fastpair.sharp.resetS!));
  });
});
