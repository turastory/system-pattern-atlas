import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/conways-law/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/conways-law/simulation";
import { STORY } from "@/entities/pattern/catalog/conways-law/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("conways-law story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { layer, domain, domainChat, reorg } = RECORDED.runs;
    expect(ch1?.body[1]).toContain(`공개 인터페이스 ${layer.published}개`);
    expect(ch1?.body[1]).toContain(`보고서 호출 ${RECORDED.features.uiDb}번`);
    expect(ch1?.note?.text).toContain(`${layer.singleTeamShare * 100}%`);
    expect(ch1?.note?.text).toContain(`평균 ${layer.handoffsPerFeature}번`);
    expect(ch2?.body[0]).toContain(`${domain.singleTeamShare * 100}%의 기능`);
    expect(ch2?.body[0]).toContain(`기능당 넘김은 ${domain.handoffsPerFeature}번`);
    expect(ch3?.body[1]).toContain(`호출 ${domain.detours}번`);
    expect(ch3?.body[1]).toContain(
      `전파 비용은 ${domain.propagationCost}로 이 경로가 없는 시스템의 ${domainChat.propagationCost}`,
    );
    expect(ch4?.body[1]).toContain(`우회는 ${domainChat.detours}번`);
    expect(ch4?.body[1]).toContain(`기능당 넘김은 ${domainChat.handoffsPerFeature}번`);
    expect(ch5?.body[1]).toContain(`기능 ${RECORDED.reorgAt}개를 만든 뒤`);
    expect(ch5?.body[1]).toContain(`의존 ${reorg.mismatchedEdges}개`);
    expect(ch5?.body[1]).toContain(`${reorg.features}개 가운데 ${reorg.mismatchFeatures}개`);
    const en = STORY.en.chapters;
    expect(en[1]?.body[0]).toContain(`${domain.handoffsPerFeature} per feature`);
    expect(en[4]?.body[1]).toContain(`${reorg.mismatchFeatures} of the ${reorg.features} features`);
  });

  it("labels the lab as a model in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[1]).toContain("모델");
    expect(STORY.en.chapters[0]?.body[1]).toContain("model");
    for (const story of [STORY.ko, STORY.en])
      for (const chapter of story.chapters.slice(0, 5))
        expect(chapter.body.join(" ") + (chapter.note?.text ?? ""), chapter.title).toMatch(
          /이 시뮬레이션에서|in this simulation|In this simulation/,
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
