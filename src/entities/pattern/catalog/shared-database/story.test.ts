import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/shared-database/recordedRuns";
import { STORY } from "@/entities/pattern/catalog/shared-database/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};

describe("shared-database story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "shared",
      "rename",
      "typeChange",
      "lock",
      "perService",
      "lint",
    ]);
  });

  it("labels the runs as local and quotes them", () => {
    expect(text(0)).toContain("직접 만든 예시");
    expect(text(0)).toContain(`고객 ${RECORDED.data.customers}명과 주문 1,000건`);
    expect(text(1)).toContain(`로컬 실행(SQLite ${RECORDED.sqlite})`);
    expect(text(1)).toContain(
      `질의 ${RECORDED.rename.queries}개 중 ${RECORDED.rename.failed}개가 no such column 오류로`,
    );
    expect(text(1)).toContain(`(${RECORDED.rename.error})`);
    expect(text(1)).toContain(`그중 ${RECORDED.rename.otherTeamsFailed}개`);
    expect(text(2)).toContain(`질의 ${RECORDED.typeChange.changed}개가 다른 행`);
    expect(text(2)).toContain(
      `${RECORDED.typeChange.bigAccountsBefore}행에서 ${RECORDED.typeChange.bigAccountsAfter}행`,
    );
    expect(text(2)).toContain(`고객 ${RECORDED.creditCheck.customer}에게 250,000센트`);
    expect(text(3)).toContain(`INSERT ${RECORDED.lock.attempts}번이 모두 database is locked`);
    expect(text(3)).toContain(`중앙값 ${RECORDED.lock.waitMs}ms`);
    expect(text(4)).toContain(
      `영수증 1,000건과 한도 검사 ${RECORDED.perService.creditChecks}건은 실패 ${RECORDED.perService.failed}건, 바뀐 응답 ${RECORDED.perService.changed}건`,
    );
    expect(text(5)).toContain(
      `질의 ${RECORDED.lint.queries}개에 돌리자 ${RECORDED.lint.crossTeam}개`,
    );
  });

  it("says the same numbers in English", () => {
    expect(text(1, "en")).toContain("3 of the 7 queries failed with a no such column error");
    expect(text(1, "en")).toContain(`(${RECORDED.rename.error})`);
    expect(text(2, "en")).toContain("from 101 rows to 134");
    expect(text(3, "en")).toContain(`median of ${RECORDED.lock.waitMs} ms`);
    expect(text(5, "en")).toContain("found 4 that use another team's tables");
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
    const links = (locale: "ko" | "en") =>
      STORY[locale].chapters.flatMap((chapter) =>
        [...chapter.body, chapter.note?.text ?? ""].flatMap((part) =>
          [...part.matchAll(/\]\(([a-z-]+)\)/g)].map((match) => match[1]),
        ),
      );
    expect(links("en")).toEqual(links("ko"));
  });
});
