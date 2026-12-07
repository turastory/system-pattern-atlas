import { describe, expect, it } from "vitest";

import {
  BUDGET,
  DECISIONS,
  EXHAUSTED,
  LEDGER,
  SPENT,
  TABLE,
} from "@/entities/pattern/catalog/error-budget/simulation";
import { minutes, pct0 } from "@/entities/pattern/catalog/error-budget/stage";
import { STORY } from "@/entities/pattern/catalog/error-budget/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";
import { consumed } from "@/snippets/error-budget/errorBudget";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const share = (bad: number) => pct0(bad / BUDGET.requests);

describe("error-budget story", () => {
  it("plays every chapter's view in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "budget",
      "spend",
      "count",
      "policy",
    ]);
  });

  it("quotes the budgets and the recorded run", () => {
    expect(text(0)).toContain(
      `99%는 ${minutes(TABLE[0]!.minutes)}분, 99.9%는 ${minutes(TABLE[1]!.minutes)}분, 99.99%는 ${minutes(TABLE[2]!.minutes)}분`,
    );
    expect(text(0)).toContain(
      `요청 ${LEDGER.requests.eligible.toLocaleString("en-US")}건의 1%, ${BUDGET.requests.toFixed(0)}건`,
    );
    expect(text(1)).toContain("로컬 실행");
    expect(text(1)).toContain(`${SPENT.quiet.bad}건으로 예산의 ${share(SPENT.quiet.bad)}`);
    expect(text(1)).toContain(`${SPENT.peak.bad}건으로 ${share(SPENT.peak.bad)}`);
    expect(text(1)).toContain(`${SPENT.partial.bad}건으로 ${share(SPENT.partial.bad)}`);
    expect(text(1)).toContain(`${EXHAUSTED.requests + 1}초에 예산`);
    expect(text(1)).toContain(
      `${LEDGER.requests.bad}건으로 예산의 ${pct0(consumed(LEDGER.requests))}`,
    );
    expect(text(2)).toContain(`나쁜 창 ${SPENT.partial.badWindows}개로 예산의 667%`);
    expect(text(2)).toContain(
      `창 기준 예산은 ${EXHAUSTED.windows + 1}초에, 요청 기준 예산은 ${EXHAUSTED.requests + 1}초에`,
    );
    const held = DECISIONS.filter((d) => !d.isAllowed).length;
    expect(text(3)).toContain(`세 건이 보류`);
    expect(held).toBe(3);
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
    expect(text(1, "en")).toContain("local run");
    expect(text(1, "en")).toContain(`cost ${SPENT.peak.bad}, ${share(SPENT.peak.bad)}`);
  });
});
