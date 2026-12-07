import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dependency-injection/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/dependency-injection/simulation";
import { STORY } from "@/entities/pattern/catalog/dependency-injection/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("dependency-injection story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { ts, swap, wiring } = RECORDED;
    expect(ch1?.body[1]).toContain(`나머지 ${6 - ts.hiddenNoInfra.passed}개`);
    expect(ch1?.body[1]).toContain(`${ts.hiddenInfra.passed}개만 통과`);
    expect(ch1?.body[1]).toContain(
      `결과는 ${RECORDED.goRuns.hiddenNoInfra.passed}개, ${RECORDED.goRuns.hiddenInfra.passed}개`,
    );
    expect(ch2?.body[1]).toContain(`중앙값은 ${ts.injectedFakes.medianMs.toFixed(3)}ms`);
    expect(ch2?.body[1]).toContain(`중앙값은 ${ts.injectedIntegration.medianMs}ms`);
    expect(ch3?.body[1]).toContain(
      `서비스 파일 ${swap.hiddenFilesEdited.length}개를 ${swap.hiddenEditedLines}줄`,
    );
    expect(ch3?.body[1]).toContain(`main.ts 하나를 ${swap.injectedEditedLines}줄`);
    expect(ch4?.body[1]).toContain(`TS2554 오류 ${wiring.manualTscErrors}개`);
    expect(ch4?.body[1]).toContain(`tsc 오류가 ${wiring.containerTscErrors}개`);
    expect(ch4?.body[1]).toContain(wiring.containerStartup);
    expect(ch5?.body[1]).toContain(`${wiring.locatorFailedAt}번째 요청`);
    expect(ch5?.body[1]).toContain(wiring.locatorError);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
