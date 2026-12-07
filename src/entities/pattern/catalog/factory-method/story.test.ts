import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/factory-method/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/factory-method/simulation";
import { STORY } from "@/entities/pattern/catalog/factory-method/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("factory-method story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { count, missed, bench, lint } = RECORDED;
    const directField = summaryOf("direct", "field");
    const factoryField = summaryOf("factory", "field");
    expect(ch1?.body[1]).toContain(
      `서비스 파일 ${count.directBefore.files}개에 smtp.Mailer를 만드는 리터럴이 ${count.directBefore.sites}곳`,
    );
    expect(ch2?.body[0]).toContain(`바뀐 코드 파일은 ${directField.codeFiles}개`);
    expect(ch2?.body[0]).toContain(`서비스 파일이 ${directField.services}개`);
    expect(ch2?.body[1]).toContain(`${missed.failingTests[0]}만 ${missed.error}`);
    expect(ch3?.body[2]).toContain(
      `코드 파일은 ${factoryField.codeFiles}개였고 서비스 파일은 ${factoryField.services}개`,
    );
    expect(ch4?.body[0]).toContain(
      `${count.directBefore.sites}곳에서 ${count.directProduct.sites}곳`,
    );
    expect(ch4?.body[1]).toContain(`서비스 파일은 ${summaryOf("factory", "product").services}개`);
    expect(ch5?.body[0]).toContain(`서비스 테스트 ${count.directBefore.listenerTests}개가 모두`);
    expect(ch5?.body[1]).toContain(
      `테스트 ${count.factoryBefore.tests}개 중 리스너가 필요한 것은 ${count.factoryBefore.listenerTests}개`,
    );
    expect(ch6?.body[0]).toContain(`리터럴은 ${bench.literal.ns} ns`);
    expect(ch6?.body[0]).toContain(`바로 부르면 ${bench.factoryCall.ns} ns`);
    expect(ch6?.body[0]).toContain(
      `${bench.factoryField.ns} ns였고 호출마다 ${bench.factoryField.bytes} B를 ${bench.factoryField.allocs}회`,
    );
    expect(ch6?.body[0]).toContain(RECORDED.cpu);
    expect(ch6?.body[1]).toContain(
      `depguard ${lint.directMissed.depguard}건, exhaustruct_v5 ${lint.directMissed.exhaustruct}건`,
    );
  });

  it("says the same numbers in English", () => {
    const [ch1, ch2, , ch4, ch5, ch6] = STORY.en.chapters;
    const { count, bench } = RECORDED;
    expect(ch1?.body[1]).toContain(`${count.directBefore.files} service files held 5 literals`);
    expect(ch2?.body[0]).toContain(`${summaryOf("direct", "field").codeFiles} code files changed`);
    expect(ch4?.body[0]).toContain(`went from 5 to ${count.directProduct.sites}`);
    expect(ch5?.body[1]).toContain(`0 of ${count.factoryBefore.tests} tests`);
    expect(ch6?.body[0]).toContain(`${bench.factoryField.ns} ns`);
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
