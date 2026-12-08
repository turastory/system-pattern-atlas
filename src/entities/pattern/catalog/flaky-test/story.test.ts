import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/flaky-test/recordedRuns";
import { outcomeOf, type SceneId } from "@/entities/pattern/catalog/flaky-test/simulation";
import { STORY } from "@/entities/pattern/catalog/flaky-test/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("flaky-test story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, , ch5] = STORY.ko.chapters;
    const t = RECORDED.ts.beforeDefault.tests;
    expect(ch1?.body[1]).toContain(
      `sleep 테스트는 ${t.timing}번, 포트 테스트는 ${t.portA}번과 ${t.portB}번, 무작위 id 테스트는 ${t.random}번, replica 테스트는 ${t.retryPlain}번`,
    );
    expect(ch1?.body[1]).toContain(`200번 중 ${RECORDED.ts.beforeDefault.failedRuns}번`);
    expect(ch2?.body[0]).toContain(`${RECORDED.ts.beforeShuffle.tests.order}번 실패`);
    expect(ch2?.body[0]).toContain(
      `-count=200에서 ${RECORDED.go.beforeCount.TestStartsEmpty.failed}번, -shuffle=1부터 200까지에서 ${RECORDED.go.beforeShuffle.TestStartsEmpty.failed}번`,
    );
    const { retry } = RECORDED;
    expect(ch3?.body[1]).toContain(`재시도**(retry)가 없는 테스트는 ${retry.plainFailed}번 실패`);
    expect(ch3?.body[1]).toContain(
      `${retry.retriedPassed}번 두 번째 이상 시도에서 통과했고, 실패는 ${retry.retriedFailed}번`,
    );
    expect(ch5?.body[1]).toContain(`테스트마다 ${RECORDED.go.after.TestStartsEmpty.runs}번`);
  });

  it("labels the lab as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[0]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[0]).toContain("constructed example");
  });

  it("ends every scene in the outcome its chapter describes", () => {
    const scenes: SceneId[] = ["runs", "order", "retry", "quarantine", "fixed"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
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
