import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/layered-architecture/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/layered-architecture/simulation";
import { STORY } from "@/entities/pattern/catalog/layered-architecture/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("layered-architecture story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(`파일 ${RECORDED.rule.mixedFilesEdited.length}개`);
    expect(ch2?.body[1]).toContain(RECORDED.rule.layeredFilesEdited[0]);
    expect(ch3?.body[1]).toContain(
      `${RECORDED.closed.businessMethods}개 중 ${RECORDED.closed.passThrough.join(", ")} ${RECORDED.closed.passThrough.length}개`,
    );
    expect(ch3?.body[1]).toContain(
      `${RECORDED.closed.goPassThrough.join(", ")} ${RECORDED.closed.goPassThrough.length}개`,
    );
    expect(ch3?.body[1]).toContain(`${RECORDED.bench.throughLayersNs}ns`);
    expect(ch3?.body[1]).toContain(`${RECORDED.bench.repositoryDirectNs}ns`);
    expect(ch4?.body[1]).toContain(`${RECORDED.open.businessMethods}개로`);
    expect(ch4?.body[1]).toContain(`파일 ${RECORDED.open.presentationFilesImportingData.length}개`);
    for (const file of RECORDED.field.layeredFilesEdited) expect(ch5?.body[1]).toContain(file);
    expect(ch5?.body[1]).toContain(
      `파일 ${RECORDED.field.layeredFilesEdited.length}개를 ${RECORDED.field.layeredLines}줄`,
    );
    expect(ch5?.body[1]).toContain(`파일 1개를 ${RECORDED.field.mixedLines}줄`);
    expect(ch6?.body[1]).toContain(`오류 ${RECORDED.upward.tscErrors}개`);
    expect(ch6?.body[1]).toContain(`오류 ${RECORDED.upward.eslintErrors}건`);
    expect(RECORDED.upward.goCycleBuild).toContain("import cycle not allowed");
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
