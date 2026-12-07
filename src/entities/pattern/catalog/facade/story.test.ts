import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/facade/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/facade/simulation";
import { STORY } from "@/entities/pattern/catalog/facade/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("facade story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const direct = summaryOf("direct");
    const facade = summaryOf("facade");
    const { shape, depguard, previewDeps } = RECORDED;
    expect(ch1?.body[1]).toContain(
      `주문 클라이언트 4개가 하위 시스템 패키지를 ${shape.directBefore.imports}번`,
    );
    expect(ch1?.body[1]).toContain(
      `호출은 ${shape.directBefore.calls}곳, 코드는 ${shape.directBefore.lines}줄`,
    );
    expect(ch1?.body[1]).toContain(`3개씩 ${shape.directBefore.tests}개`);
    expect(ch2?.body[0]).toContain(
      `클라이언트 쪽 파일 ${direct.clientFiles}개(코드 4개, 테스트 4개)`,
    );
    expect(ch2?.body[0]).toContain(`${direct.added}줄이 늘고 ${direct.removed}줄이 줄었`);
    expect(ch2?.body[0]).toContain(
      `${shape.directBefore.calls}곳에서 ${shape.directAfter.calls}곳`,
    );
    expect(ch3?.body[0]).toContain(
      `${shape.directBefore.lines}줄에서 ${shape.facadeBefore.lines}줄`,
    );
    expect(ch3?.body[0]).toContain(`한 파일의 ${shape.facadeBefore.tests}개`);
    expect(ch3?.body[1]).toContain(`그 테스트 ${facade.callerFiles}개`);
    expect(ch3?.body[1]).toContain(`${facade.added}줄이 늘고 ${facade.removed}줄이 줄었`);
    expect(ch3?.body[1]).toContain(`클라이언트 파일은 ${facade.clientFiles}개`);
    expect(previewDeps.facadeBefore).toEqual(["pricing"]);
    expect(ch4?.body[1]).toContain(
      `파일 ${depguard.directBefore.files}개에서 import ${depguard.directBefore.issues}건`,
    );
    expect(ch4?.body[1]).toContain(`퍼사드 쪽은 ${depguard.facadeBefore.issues}건`);
    expect(ch5?.body[1]).toContain(
      `메서드가 ${shape.facadeBefore.methods}개에서 ${shape.facadeGrown.methods}개`,
    );
    expect(ch5?.body[1]).toContain(
      `${previewDeps.facadeGrown.join(", ")} ${previewDeps.facadeGrown.length}개`,
    );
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
