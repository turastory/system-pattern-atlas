import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/mutation-testing/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/mutation-testing/simulation";
import { STORY } from "@/entities/pattern/catalog/mutation-testing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

describe("mutation-testing story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { coverage, stryker, ignored, incremental, vitestMs, tests } = RECORDED;
    expect(coverage.weak).toEqual({ lines: 100, statements: 100, branches: 100, functions: 100 });
    expect(ch1?.body[0]).toContain(`약한 테스트 ${tests.weak}개`);
    expect(ch2?.body[1]).toContain(
      `뮤턴트 ${stryker.weak.mutants}개를 만들었고, 약한 테스트는 ${stryker.weak.killed}개를 죽이고 ${stryker.weak.survived}개를 살렸`,
    );
    expect(ch2?.body[1]).toContain(`${stryker.weak.score}%`);
    expect(ch3?.body[0]).toContain(`보강한 테스트 ${tests.strong}개`);
    expect(ch3?.body[0]).toContain(
      `뮤턴트 ${stryker.strong.mutants}개 중 ${stryker.strong.killed}개가 죽어 점수가 ${stryker.strong.score}%`,
    );
    expect(ch4?.body[1]).toContain(
      `${ignored.killed}개가 죽고 ${ignored.ignored}개가 ignored가 되어 점수 ${ignored.score}%`,
    );
    expect(ch5?.body[0]).toContain(`vitest로 한 번 돌리는 데 ${seconds(vitestMs.strong)}`);
    expect(ch5?.body[0]).toContain(`Stryker 전체 실행에 ${seconds(stryker.strong.ms)}`);
    expect(ch5?.body[0]).toContain(`평균 ${stryker.strong.testsPerMutant}개`);
    expect(ch5?.body[0]).toContain(`${incremental.total}개 결과를 모두 재사용`);
    expect(ch5?.body[0]).toContain(`${seconds(incremental.ms)}가 걸렸`);
  });

  it("labels the lab as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[0]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[0]).toContain("constructed example");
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
