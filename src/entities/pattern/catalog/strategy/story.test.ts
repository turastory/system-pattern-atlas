import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/strategy/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/strategy/simulation";
import { STORY } from "@/entities/pattern/catalog/strategy/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("strategy story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const sw = summaryOf("switch");
    const st = summaryOf("strategy");
    const { shape, testCases, bench } = RECORDED;
    expect(ch1?.body[1]).toContain(
      `switch는 ${shape.switchBefore.switches}곳, constant와 linear의 case는 모두 ${shape.switchBefore.cases}개`,
    );
    expect(ch2?.body[0]).toContain(
      `기존 파일 ${sw.existingFiles}개(코드 ${sw.existingCode}개, 테스트 ${sw.existingTests}개)`,
    );
    expect(ch2?.body[0]).toContain(`${sw.added}줄이 늘고 ${sw.removed}줄이 줄었`);
    expect(ch2?.body[0]).toContain(
      `case는 ${shape.switchBefore.cases}개에서 ${shape.switchAfter.cases}개`,
    );
    expect(ch3?.body[1]).toContain(`backoff.go ${st.existingFiles}개만`);
    expect(ch3?.body[1]).toContain(`새 파일 ${st.newFiles}개`);
    expect(ch3?.body[1]).toContain(
      `${testCases.strategyBefore}개에서 ${testCases.strategyAfter}개`,
    );
    expect(ch3?.note?.text).toContain(`${st.added}줄로 switch 쪽 ${sw.added}줄`);
    expect(ch4?.body[1]).toContain(`grpc-go ${RECORDED.grpcGo.slice(1)}`);
    expect(ch5?.body[1]).toContain(
      `switch ${bench.switch.medianNs}ns, 인터페이스 ${bench.interface.medianNs}ns, 함수 값 ${bench.func.medianNs}ns`,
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
