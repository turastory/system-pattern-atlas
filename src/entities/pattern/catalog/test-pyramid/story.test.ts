import { describe, expect, it } from "vitest";

import {
  bugResult,
  countByLevel,
  RECORDED,
} from "@/entities/pattern/catalog/test-pyramid/recordedRuns";
import { outcomeOf, suiteSummary } from "@/entities/pattern/catalog/test-pyramid/simulation";
import { STORY } from "@/entities/pattern/catalog/test-pyramid/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("test-pyramid story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const cone = countByLevel("cone");
    expect(ch1?.body[1]).toContain(
      `테스트 ${RECORDED.tests.cone.length}개 가운데 E2E가 ${cone.E2E}개, 서비스 ${cone.Service}개, 단위 ${cone.Unit}개`,
    );
    expect(ch1?.body[1]).toContain(`중앙값 ${RECORDED.timeUs.cone.median}µs`);
    const coneFails = (["cap", "boundary", "wiring", "save"] as const).map(
      (bug) => `${bug} ${bugResult(bug, "cone").failed}개`,
    );
    expect(ch2?.body[1]).toContain(coneFails.join(", "));
    expect(ch2?.body[1]).toContain(`wiring의 ${bugResult("wiring", "cone").inBugPkg}개뿐`);
    expect(bugResult("cap", "cone").inBugPkg + bugResult("boundary", "cone").inBugPkg).toBe(0);
    expect(bugResult("save", "cone").inBugPkg).toBe(0);
    const unit = countByLevel("unit");
    const unitPricing = RECORDED.tests.unit.filter((t) => t.pkg === "pricing").length;
    expect(ch3?.body[0]).toContain(`**단위 테스트** ${unitPricing}개, 저장소 단위 테스트 2개`);
    expect(unit.Unit).toBe(unitPricing + 2);
    expect(ch3?.body[0]).toContain(`중앙값 ${RECORDED.timeUs.unit.median}µs`);
    expect(bugResult("cap", "unit").failed).toBe(2);
    expect(bugResult("boundary", "unit").inBugPkg).toBe(2);
    expect(bugResult("wiring", "unit").failed + bugResult("save", "unit").failed).toBe(0);
    const pyramid = countByLevel("pyramid");
    const pyramidPricing = RECORDED.tests.pyramid.filter((t) => t.pkg === "pricing").length;
    expect(ch4?.body[1]).toContain(
      `단위 테스트 ${pyramidPricing}개, 저장소 단위 테스트 2개, checkout의 서비스 테스트 ${pyramid.Service}개, E2E 테스트 ${pyramid.E2E}개`,
    );
    expect(ch4?.body[1]).toContain(
      `모두 ${suiteSummary("pyramid").failed}개로 cone의 ${suiteSummary("cone").failed}개`,
    );
    expect(ch4?.body[1]).toContain(`그중 ${suiteSummary("pyramid").inBugPkg}개`);
    expect(ch4?.body[1]).toContain(`중앙값 ${RECORDED.timeUs.pyramid.median}µs`);
    const { refactor } = RECORDED;
    expect(ch5?.body[0]).toContain(`${refactor.added}줄이 늘고 ${refactor.removed}줄이 줄었`);
    expect(ch5?.body[0]).toContain(
      `테스트 ${refactor.notRun.unit}개가 돌지 못했고, 그중 ${refactor.referencing.unit}개`,
    );
    const { workflow } = RECORDED;
    expect(ch6?.body[1]).toContain(
      `단위 테스트 ${workflow.unit.passed}개(최상위 ${workflow.unit.topLevel}개, 하위 테스트 ${workflow.unit.passed - workflow.unit.topLevel}개)`,
    );
    expect(ch6?.body[1]).toContain(`E2E 테스트 ${workflow.e2e.passed}개를 돌렸`);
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
