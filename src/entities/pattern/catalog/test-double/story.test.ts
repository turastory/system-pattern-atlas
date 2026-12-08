import { describe, expect, it } from "vitest";

import { RECORDED, TRANSFER_CALLS } from "@/entities/pattern/catalog/test-double/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/test-double/simulation";
import { STORY } from "@/entities/pattern/catalog/test-double/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("test-double story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, , ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { v1 } = RECORDED.runs;
    const drift = RECORDED.runs["v2-drift"];
    const refactor = RECORDED.runs["v1-refactor"];
    const v1Total = v1.mock.tests + v1.fake.tests + v1.real.tests + v1.generated.tests;
    expect(ch1?.body[1]).toContain(`v1의 지갑 테스트 ${v1Total}개는 모두 통과`);
    expect(ch3?.body[1]).toContain(TRANSFER_CALLS.expected.join(", "));
    expect(ch3?.body[1]).toContain(`v1의 목 테스트 ${v1.mock.tests}개는 모두 통과`);
    expect(drift.mock.failed).toHaveLength(0);
    expect(drift.generated.failed).toHaveLength(0);
    expect(ch4?.body[0]).toContain(
      `목 테스트 ${drift.mock.tests}개와 mockery로 만든 스텁 테스트 ${drift.generated.tests}개는 모두 통과`,
    );
    expect(ch4?.body[0]).toContain(
      `테스트는 ${drift.real.tests}개 중 ${drift.real.failed.length}개가 ${RECORDED.why["v2-drift"]?.["real/DepositNewAccount"]}로 실패`,
    );
    expect(ch5?.body[1]).toContain(`계약 테스트 ${drift.contractfilestore.tests}개씩을 모두 통과`);
    expect(drift.contractfake.failed).toHaveLength(0);
    expect(ch5?.body[1]).toContain(
      `Fake로 돌린 ${drift.fake.tests}개 가운데 새 계좌 입금과 새 계좌로의 송금 ${drift.fake.failed.length}개가 실패`,
    );
    expect(ch6?.body[0]).toContain(
      `목 테스트는 ${refactor.mock.tests}개 중 ${refactor.mock.failed.length}개가 실패`,
    );
    expect(ch6?.body[0]).toContain(
      `페이크 테스트 ${refactor.fake.tests}개와 실제 저장소 테스트 ${refactor.real.tests}개는 모두 통과`,
    );
    const [diff] = RECORDED.diff["v1-refactor"];
    expect(ch6?.body[0]).toContain(`${diff.added}줄이 늘고 ${diff.removed}줄이 줄었고`);
  });

  it("labels the lab as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[0]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[0]).toContain("constructed example");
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
