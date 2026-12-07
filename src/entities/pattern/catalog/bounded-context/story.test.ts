import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/bounded-context/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/bounded-context/simulation";
import { STORY } from "@/entities/pattern/catalog/bounded-context/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("bounded-context story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, , ch5] = STORY.ko.chapters;
    const shared = summaryOf("addresses", "shared");
    const contexts = summaryOf("addresses", "contexts");
    const renameShared = summaryOf("rename", "shared");
    const renameContexts = summaryOf("rename", "contexts");
    expect(ch1?.body[1]).toContain(`필드가 ${RECORDED.sharedFields.length}개`);
    expect(ch1?.body[1]).toContain(
      `청구 코드가 그중 ${RECORDED.usedBy.billing.length}개를, 배송 코드가 ${RECORDED.usedBy.shipping.length}개`,
    );
    expect(ch2?.body[1]).toContain(`오류 ${shared.errors}개가 파일 ${shared.files}개`);
    expect(ch2?.body[1]).toContain(`그중 ${shared.billing}개가 청구 쪽`);
    expect(ch3?.body[1]).toContain(`오류 ${contexts.errors}개가 파일 ${contexts.files}개`);
    expect(ch3?.body[1]).toContain(
      `배송 파일에 ${contexts.shipping}개, 배송 쪽 번역 함수에 ${contexts.boundary}개였고, 청구 쪽은 ${contexts.billing}개`,
    );
    const { BillingAccount, Recipient, CustomerRegistered } = RECORDED.contextModels;
    expect(ch3?.note?.text).toContain(
      `BillingAccount ${BillingAccount}개, Recipient ${Recipient}개, 고객 가입 이벤트 ${CustomerRegistered}개`,
    );
    expect(ch3?.note?.text).toContain(`두 파일 ${RECORDED.translators.lines}줄`);
    expect(ch5?.body[1]).toContain(`오류 ${renameContexts.errors}개가 번역 함수 두 개에만`);
    expect(renameContexts.boundary).toBe(renameContexts.errors);
    expect(ch5?.body[1]).toContain(`오류 ${renameShared.errors}개가 파일 ${renameShared.files}개`);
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
