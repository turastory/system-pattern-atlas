import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/continuous-integration/recordedRuns";
import {
  conflictLines,
  mergeOf,
  outcomeOf,
  run,
  staleCallSites,
} from "@/entities/pattern/catalog/continuous-integration/simulation";
import { STORY } from "@/entities/pattern/catalog/continuous-integration/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("continuous-integration story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const weekly = run("weekly").summary;
    const daily = run("daily").summary;
    expect(ch1?.body[1]).toContain(`브랜치 빌드는 ${weekly.branchBuilds}번 모두 초록`);
    expect(weekly.greenBranchBuilds).toBe(weekly.branchBuilds);
    expect(ch1?.body[1]).toContain(
      `${weekly.merges}번 중 ${weekly.conflictedMerges}번이 충돌했고, 파일 ${weekly.files}개에서 ${weekly.lines}줄`,
    );
    const dan = mergeOf("weekly", 5, "dan")!;
    expect(ch1?.body[1]).toContain(`두 파일 ${conflictLines(dan)}줄`);
    expect(Object.keys(dan.conflicts)).toHaveLength(2);
    expect(ch2?.body[1]).toContain(
      `합친 횟수는 ${daily.merges}번으로 늘었고, 충돌은 ${daily.conflictedMerges}번, 파일은 매번 1개, 충돌 줄은 모두 ${daily.lines}줄`,
    );
    expect(daily.files).toBe(daily.conflictedMerges);
    expect(ch3?.body[1]).toContain(`호출 ${staleCallSites("daily")}곳을 고쳤습니다`);
    expect(ch3?.body[1]).toContain(`호출 ${staleCallSites("weekly")}곳을 고쳐야`);
    expect(ch4?.body[1]).toContain(
      `통합 빌드 ${daily.integrationBuilds}번 중 ${daily.redIntegrationBuilds}번이 빨강`,
    );
    expect(ch5?.body[0]).toContain("세 단계가 모두 초록");
    expect(RECORDED.untested.green).toBe(true);
  });

  it("labels the history as a constructed example in both languages", () => {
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
