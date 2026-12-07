import { describe, expect, it } from "vitest";

import {
  BASELINE_P99,
  CPU_PEAK,
  PAGES,
  USERS,
  WINDOW,
} from "@/entities/pattern/catalog/symptom-based-alerting/simulation";
import { ms1, pct } from "@/entities/pattern/catalog/symptom-based-alerting/stage";
import { STORY } from "@/entities/pattern/catalog/symptom-based-alerting/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const n = (value: number) => value.toLocaleString("en-US");
const after = (alert: string) => {
  const page = PAGES.find((item) => item.alert === alert)!;
  return page.from - WINDOW[page.incident as keyof typeof WINDOW][0];
};

describe("symptom-based-alerting story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "cpu",
      "replica",
      "dep",
      "matrix",
    ]);
  });

  it("says the run is local and quotes it", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`최대 ${pct(CPU_PEAK)}`);
    expect(text(0)).toContain(`시작 ${after("CPUHigh")}초 뒤`);
    expect(text(0)).toContain(`${n(USERS.cpu.sent)}건 가운데 0건`);
    expect(text(0)).toContain(`평소 ${ms1(BASELINE_P99)}에서 최대 ${ms1(USERS.cpu.p99Peak)}`);
    expect(text(1)).toContain(`${after("TargetDown")}초 뒤`);
    expect(text(1)).toContain(`${n(USERS.replica.sent)}건 가운데 0건`);
    expect(text(2)).toContain(`${n(USERS.dep.sent)}건 가운데 ${n(USERS.dep.bad)}건`);
    expect(text(2)).toContain(`최대 ${pct(USERS.dep.errorRatioPeak)}`);
    expect(text(2)).toContain(`시작 ${after("EdgeErrorRatioHigh")}초 뒤`);
    expect(text(3)).toContain(pct(USERS.dep.bad / USERS.dep.sent));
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
    expect(text(2, "en")).toContain(`${n(USERS.dep.bad)} errors out of ${n(USERS.dep.sent)}`);
  });
});
