import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/contract-testing/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/contract-testing/simulation";
import { STORY } from "@/entities/pattern/catalog/contract-testing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("contract-testing story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, , ch4, ch5] = STORY.ko.chapters;
    expect(ch1?.body[1]).toContain(
      `단위 테스트 ${RECORDED.tests.provider_unit}개와 스텁을 쓴 order-web 테스트 ${RECORDED.tests.consumer_stub}개`,
    );
    expect(ch1?.body[1]).toContain(`${RECORDED.realGet.v2}였습니다`);
    expect(ch2?.body[0]).toContain(`${RECORDED.tests.real_call}개 중 1개가 실패`);
    expect(ch4?.body[1]).toContain(`${RECORDED.pactFile.bytes.toLocaleString("en-US")}바이트`);
    expect(ch4?.body[1]).toContain(RECORDED.pactFile.fields.join(", "));
    expect(ch4?.body[2]).toContain(RECORDED.mismatch);
    expect(ch5?.body[0]).toContain(RECORDED.realCancel.v4);
    expect(ch5?.body[1]).toContain(`${RECORDED.installKb.toLocaleString("en-US")}KB`);
    expect(ch5?.body[1]).toContain(`Pact 검증 ${RECORDED.medianMs.pact_verify}ms`);
    expect(ch5?.body[1]).toContain(`단위 테스트 ${RECORDED.medianMs.provider_unit}ms`);
  });

  it("says the same numbers in English", () => {
    const [ch1, , , ch4, ch5] = STORY.en.chapters;
    expect(ch1?.body[1]).toContain(`showed ${RECORDED.realGet.v2}`);
    expect(ch4?.body[1]).toContain(`${RECORDED.pactFile.bytes.toLocaleString("en-US")} bytes`);
    expect(ch4?.body[2]).toContain(RECORDED.mismatch);
    expect(ch5?.body[0]).toContain(RECORDED.realCancel.v4);
    expect(ch5?.body[1]).toContain(`${RECORDED.medianMs.pact_verify} ms for Pact verification`);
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
