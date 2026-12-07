import { describe, expect, it } from "vitest";

import { RECORDED, total } from "@/entities/pattern/catalog/anti-corruption-layer/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/anti-corruption-layer/simulation";
import { STORY } from "@/entities/pattern/catalog/anti-corruption-layer/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("anti-corruption-layer story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const direct = summaryOf("statusRename", "direct");
    const acl = summaryOf("statusRename", "acl");
    const amountDirect = summaryOf("amountString", "direct");
    const amountAcl = summaryOf("amountString", "acl");
    expect(ch1?.body[2]).toContain(
      `서비스 파일 ${Object.keys(RECORDED.legacyReads.direct).length}개가 모두`,
    );
    expect(ch1?.body[2]).toContain(`${total(RECORDED.legacyReads.direct)}곳`);
    expect(ch2?.body[0]).toContain(`오류 ${direct.errors}개가 서비스 파일 ${direct.files}개`);
    expect(ch2?.body[0]).toContain(`파일 ${amountDirect.files}개에 오류 ${amountDirect.errors}개`);
    expect(ch3?.body[1]).toContain(`레거시 필드 ${total(RECORDED.legacyReads.acl)}곳`);
    expect(ch3?.body[1]).toContain(`오류 ${acl.errors}개가 났고`);
    expect(acl.domain).toBe(0);
    expect(ch3?.body[1]).toContain(`계층에만 오류 ${amountAcl.layer}개`);
    expect(amountAcl.domain).toBe(0);
    expect(ch3?.note?.text).toContain(
      `번역 함수 ${RECORDED.layerSize.translatorLines}줄과 Order 모델 ${RECORDED.layerSize.modelLines}줄`,
    );
    const { amounts, wrongPerPath, fix } = RECORDED.money;
    expect(ch4?.body[0]).toContain(
      `금액 ${amounts.toLocaleString("en-US")}개 중 ${wrongPerPath}개`,
    );
    expect(ch4?.body[0]).toContain(`${RECORDED.layerTests.got}이 나옵니다`);
    expect(ch4?.body[1]).toContain(`파일 ${fix.direct.files}개를 고쳐야`);
    expect(ch4?.body[1]).toContain(`테스트 사례 ${RECORDED.layerTests.cases}개 중`);
    expect(ch4?.body[2]).toContain(`상태 코드 ${RECORDED.unknownStatus.code}`);
    expect(ch5?.body[0]).toContain(
      `서비스 파일 ${RECORDED.eslintFlagged.direct}개가 모두 걸렸고, 계층 변형은 ${RECORDED.eslintFlagged.acl}개`,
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
