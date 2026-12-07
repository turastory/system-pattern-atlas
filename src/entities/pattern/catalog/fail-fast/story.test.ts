import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/fail-fast/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/fail-fast/simulation";
import { STORY } from "@/entities/pattern/catalog/fail-fast/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("fail-fast story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { lazy, strict } = RECORDED.startup;
    const { clamp } = RECORDED.order;
    const { errcheck, cost } = RECORDED;
    expect(ch1?.body[1]).toContain(`${lazy.requests}개를 보내자 주문 ${lazy.ok}개가 성공`);
    expect(ch1?.body[1]).toContain(
      `환불 요청 ${lazy.refunds}개는 모두 실패했고, 첫 실패는 ${lazy.firstFail}번째`,
    );
    expect(ch1?.note?.text).toContain(lazy.message);
    expect(ch2?.body[1]).toContain(`종료 코드 ${strict.exit}`);
    expect(ch2?.body[1]).toContain(`${strict.runs}회 중앙값 ${strict.medianMs}ms`);
    expect(ch3?.body[1]).toContain(RECORDED.order.nocheck.message);
    expect(ch3?.body[2]).toContain(`주문 ${clamp.billed}개가 오류 없이`);
    expect(ch3?.body[2]).toContain(`${clamp.negative}개 모두 합계가 음수`);
    expect(ch4?.body[1]).toContain(`청구는 ${RECORDED.order.checked.billed}건`);
    expect(ch5?.body[1]).toContain(`golangci-lint ${RECORDED.golangciLint}`);
    expect(ch5?.body[1]).toContain(`${errcheck.dropped.calls.length}건을 보고`);
    expect(ch5?.body[1]).toContain(`${errcheck.droppedDefaults.calls.length}건만 보고`);
    expect(ch6?.body[1]).toContain(`${cost.downFrom}초부터 ${cost.downUntil}초까지`);
    expect(ch6?.body[1]).toContain(
      `${cost.strict.requests}개 요청 중 ${cost.strict.served}개에 응답해 ${cost.strict.availability.toFixed(1)}%`,
    );
    expect(ch6?.body[1]).toContain(`flush ${cost.tolerant.flushErrors}번`);
    expect(ch6?.body[1]).toContain(cost.dialError);
  });

  it("says the same numbers in English", () => {
    const [ch1, ch2, , , ch5, ch6] = STORY.en.chapters;
    const { lazy, strict } = RECORDED.startup;
    expect(ch1?.body[1]).toContain(`of ${lazy.requests} requests`);
    expect(ch1?.body[1]).toContain(`${lazy.ok} orders succeeded`);
    expect(ch1?.body[1]).toContain(`at request ${lazy.firstFail}`);
    expect(ch2?.body[1]).toContain(`${strict.medianMs} ms, the median of ${strict.runs}`);
    expect(ch5?.body[1]).toContain(`reported ${RECORDED.errcheck.dropped.calls.length} issues`);
    expect(ch6?.body[1]).toContain(
      `${RECORDED.cost.strict.served} of ${RECORDED.cost.strict.requests} requests, 70.0%`,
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
