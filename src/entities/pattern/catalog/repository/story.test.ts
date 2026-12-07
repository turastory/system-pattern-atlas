import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/repository/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/repository/simulation";
import { STORY } from "@/entities/pattern/catalog/repository/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("repository story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const inline = summaryOf("inline");
    const repo = summaryOf("repo");
    const { sql, tests, shape } = RECORDED;
    expect(ch1?.body[1]).toContain(`도메인 파일 ${sql.inline.files}개가 모두`);
    expect(ch1?.body[1]).toContain(
      `SQL 문자열 ${sql.inline.sites}개 중 ${sql.inline.columnSites}개`,
    );
    expect(ch2?.body[0]).toContain(`도메인 파일 ${inline.domain}개, 스키마, 테스트 파일 1개`);
    expect(ch2?.body[0]).toContain(`모두 ${inline.added}줄`);
    expect(inline.added).toBe(inline.removed);
    expect(ch3?.body[2]).toContain(`${repo.added}줄`);
    expect(ch3?.body[2]).toContain(`도메인 파일은 ${repo.domain}개`);
    expect(repo.files).toBe(2);
    expect(ch4?.body[1]).toContain(`도메인 테스트 ${tests.repo.noDb.tests}개`);
    expect(ch4?.body[1]).toContain(`쪽은 ${tests.inline.noDb.pass}개`);
    expect(ch4?.body[1]).toContain(`리포지토리 쪽은 ${tests.repo.noDb.pass}개가 통과`);
    expect(ch4?.body[1]).toContain(
      `${tests.inline.dbTestFiles}개에서 SQL 구현을 확인하는 ${tests.repo.dbTestFiles}개`,
    );
    expect(ch5?.body[0]).toContain(`최근 주문 ${shape.page}건`);
    expect(ch5?.body[1]).toContain(
      `문장 ${shape.generic.statements}개와 행 ${shape.generic.rows.toLocaleString("en-US")}개`,
    );
    expect(ch6?.body[0]).toContain(
      `문장 ${shape.batched.statements}개, 행 ${shape.batched.rows.toLocaleString("en-US")}개`,
    );
    expect(ch6?.body[0]).toContain(`문장 ${shape.shaped.statements}개, 행 ${shape.shaped.rows}개`);
    expect(ch6?.body[0]).toContain(`SQLite ${RECORDED.sqlite}`);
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

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
