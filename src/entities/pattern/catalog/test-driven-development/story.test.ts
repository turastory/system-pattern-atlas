import { describe, expect, it } from "vitest";

import {
  behavior,
  coverageOf,
  KATA,
  killed,
  MUTANTS,
  outcomeOf,
  phaseCounts,
  STEP,
} from "@/entities/pattern/catalog/test-driven-development/simulation";
import { STORY } from "@/entities/pattern/catalog/test-driven-development/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("test-driven-development story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`목록 ${behavior(KATA[0]!).listed}개를 it.todo`);
    const counts = phaseCounts(KATA);
    expect(ch2?.body[1]).toContain(
      `커밋 ${KATA.length}개였습니다. 실패하는 테스트를 더한 커밋 ${counts.red}개, 통과시킨 커밋 ${counts.green}개, 리팩터링 ${counts.refactor}개, 목록 ${counts.list}개, 처음부터 통과한 테스트 ${counts.test}개`,
    );
    const first = behavior(STEP.firstTry);
    expect(ch3?.body[1]).toContain(
      `동작 테스트 ${first.passed.length + first.failed.length}개 가운데 퍼펙트 게임 하나가 300 대신 190`,
    );
    expect(ch3?.body[1]).toContain(`나머지 ${first.passed.length}개는 통과`);
    expect(ch4?.body[0]).toContain(
      `동작 테스트 ${behavior(STEP.fixed).passed.length}개가 모두 통과`,
    );
    const { branches, lines } = coverageOf(STEP.final);
    expect(ch5?.body[0]).toContain(
      `분기 ${branches.total}개 중 ${branches.covered}개, 줄 ${lines.total}개 중 ${lines.covered}개`,
    );
    expect(ch5?.body[0]).toContain(`변이 ${MUTANTS.length}개`);
    expect(ch5?.body[0]).toContain(`${MUTANTS.length}개 중 ${killed()}개를 잡았습니다`);
  });

  it("labels the kata as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[1]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[1]).toContain("constructed example");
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
