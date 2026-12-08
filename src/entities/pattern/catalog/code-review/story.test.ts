import { describe, expect, it } from "vitest";

import { RECORDED, STEPS } from "@/entities/pattern/catalog/code-review/recordedRuns";
import { COMMENTS, outcomeOf, sizeOf } from "@/entities/pattern/catalog/code-review/simulation";
import { STORY } from "@/entities/pattern/catalog/code-review/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("code-review story", () => {
  it("quotes the recorded runs and the cited counts", () => {
    const [ch1, ch2, ch3, ch4] = STORY.ko.chapters;
    const big = RECORDED.big.files;
    const added = big.reduce((sum, d) => sum + d.added, 0);
    const removed = big.reduce((sum, d) => sum + d.removed, 0);
    expect(ch1?.body[1]).toContain(`결함 코멘트는 ${COMMENTS.defect}개(14%)`);
    expect(ch1?.body[1]).toContain(`코드 개선 ${COMMENTS.codeImprovement}개(29%)`);
    expect(ch1?.body[1]).toContain(`리뷰 코멘트 ${COMMENTS.total}개`);
    expect(ch2?.body[0]).toContain(`파일 ${big.length}개, ${added}줄 추가와 ${removed}줄 삭제`);
    expect(ch2?.body[0]).toContain(`소유 팀은 다섯`);
    expect(sizeOf("big").owners).toHaveLength(5);
    expect(ch3?.body[1]).toContain(`PR마다 ${STEPS.map((s) => sizeOf(s).lines).join(", ")}줄`);
    expect(ch4?.body[1]).toContain(`hmarr/codeowners ${RECORDED.codeowners}`);
    expect(ch4?.body[1]).toContain(`소유자 없는 파일은 ${RECORDED.unownedFiles}개`);
    expect(STORY.ko.chapters[4]?.body[1]).toContain(`Ajv ${RECORDED.ajv}`);
  });

  it("labels the lab as a constructed example and the gate as a model in both languages", () => {
    expect(STORY.ko.chapters[1]?.body[0]).toContain("만든 예");
    expect(STORY.en.chapters[1]?.body[0]).toContain("constructed example");
    expect(STORY.ko.chapters[4]?.body[2]).toContain("이 시뮬레이션에서");
    expect(STORY.en.chapters[4]?.body[2]).toContain("In this simulation");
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
