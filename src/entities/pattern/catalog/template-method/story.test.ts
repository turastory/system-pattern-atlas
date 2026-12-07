import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/template-method/recordedRuns";
import { framesOf, outcomeOf } from "@/entities/pattern/catalog/template-method/simulation";
import { STORY } from "@/entities/pattern/catalog/template-method/story";
import { COPY } from "@/entities/pattern/catalog/template-method/copy";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("template-method story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const { dup, fix, fragile, tests } = RECORDED;
    expect(ch1?.body[1]).toContain(`${dup.copiedLines}줄이었고, 그중 ${dup.copiedLinesInAll}줄`);
    expect(ch1?.body[1]).toContain(`${dup.copiedLines}줄 중 ${dup.copiedDuplicatedLines}줄`);
    expect(ch2?.body[1]).toContain(`두 구조 모두 ${tests.copied.before}개가 통과`);
    expect(ch2?.body[1]).toContain(
      `파일 ${fix.copiedFilesEdited.length}개를 공백 변경을 빼고 ${fix.copiedLinesIgnoringSpace}줄`,
    );
    expect(ch2?.body[1]).toContain(`importJob.ts 하나를 ${fix.templateLinesIgnoringSpace}줄`);
    expect(ch2?.body[1]).toContain(`공통으로 남은 줄은 ${RECORDED.dup.stepsLinesInAll}줄`);
    expect(ch3?.body[1]).toContain(`${fragile.baseLinesChanged}줄 바뀌자`);
    expect(ch3?.body[1]).toContain(
      `감사 기록은 ${fragile.auditedBefore}건에서 ${fragile.auditedAfter}건`,
    );
    expect(ch3?.body[2]).toContain(`tsc 오류는 ${RECORDED.rename.looseTsc}개`);
    expect(ch3?.body[2]).toContain(RECORDED.rename.hooksTsc[0]);
    expect(ch4?.body[1]).toContain(`바깥 Parse는 ${RECORDED.goShapes.embedOuterParseCalls}번`);
    expect(ch4?.body[1]).toContain(`${RECORDED.goShapes.funcs.imported}행을 가져오고`);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
  });

  it("has a caption for every frame in both languages", () => {
    for (const chapter of STORY.ko.chapters)
      for (const locale of ["ko", "en"] as const)
        expect(COPY[locale].captions[chapter.scene], chapter.scene).toHaveLength(
          framesOf(chapter.scene).length,
        );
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
