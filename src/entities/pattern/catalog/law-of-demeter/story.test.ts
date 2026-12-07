import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/law-of-demeter/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/law-of-demeter/simulation";
import { STORY } from "@/entities/pattern/catalog/law-of-demeter/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("law-of-demeter story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const ask = summaryOf("ask");
    const tell = summaryOf("tell");
    const { shape, eslint } = RECORDED;
    expect(ch1?.body[1]).toContain(`체인이 ${shape.askBefore.chains}개`);
    expect(ch1?.body[1]).toContain(`그중 ${shape.askBefore.chains3}개`);
    expect(ch1?.body[1]).toContain(`클라이언트 파일 ${shape.askBefore.chainFiles}개 모두`);
    expect(ch2?.body[0]).toContain(
      `클라이언트 파일 ${RECORDED.broken.ask.files}개에서 컴파일 오류 ${ask.errors}건`,
    );
    expect(ch2?.body[1]).toContain(
      `클라이언트 코드 파일 ${ask.clientCodeFiles}개를 포함해 파일 ${ask.files}개`,
    );
    expect(ch2?.body[1]).toContain(`${ask.added}줄이 늘고 ${ask.removed}줄이 줄었`);
    expect(ch2?.body[1]).toContain(`테스트 ${ask.testFiles}개`);
    expect(ch3?.body[1]).toContain(`체인은 ${shape.tellBefore.chains}개`);
    expect(ch3?.body[2]).toContain(`컴파일 오류는 ${tell.errors}건`);
    expect(ch3?.body[2]).toContain(`클라이언트 코드 파일은 ${tell.clientCodeFiles}개`);
    expect(ch4?.body[0]).toContain(
      `${shape.askBefore.orderMethods}개에서 ${shape.tellBefore.orderMethods}개가 됐고, 그중 ${shape.tellBefore.orderForwarders}개`,
    );
    expect(ch4?.body[0]).toContain(
      `${shape.askBefore.customerMethods}개에서 ${shape.tellBefore.customerMethods}개가 됐고, ${shape.tellBefore.customerForwarders}개`,
    );
    expect(ch4?.body[0]).toContain(
      `${shape.askBefore.orderLines}줄에서 ${shape.tellBefore.orderLines}줄`,
    );
    expect(ch5?.body[0]).toContain(`${eslint.ask}건을 보고`);
    expect(ch5?.body[0]).toContain(`체인 ${shape.askBefore.chains3}개`);
    expect(ch5?.body[0]).toContain(`예시에는 ${eslint.example}건`);
    expect(ch5?.body[1]).toContain(`${eslint.builder}건을 보고`);
    expect(ch5?.body[1]).toContain(`${eslint.getters}건으로 놓쳤`);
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
