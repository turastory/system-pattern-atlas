import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/adapter/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/adapter/simulation";
import { STORY } from "@/entities/pattern/catalog/adapter/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("adapter story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const direct = summaryOf("direct");
    const adapted = summaryOf("adapted");
    const { sdkUse, bench, depguard } = RECORDED;
    expect(ch1?.body[1]).toContain(`checkout 파일 ${sdkUse.direct.before.files}개가 모두`);
    expect(ch1?.body[1]).toContain(`SDK 호출은 ${sdkUse.direct.before.calls}곳`);
    expect(ch2?.body[1]).toContain(`checkout 파일 ${direct.checkout}개가 모두`);
    expect(ch2?.body[1]).toContain(`${direct.added}줄이 늘고 ${direct.removed}줄이 줄었`);
    expect(ch2?.body[1]).toContain(
      `${sdkUse.direct.before.calls}곳에서 ${sdkUse.direct.after.calls}곳`,
    );
    expect(ch3?.body[2]).toContain(`바뀐 파일은 ${adapted.files}개`);
    expect(ch3?.body[2]).toContain(`checkout 파일은 ${adapted.checkout}개`);
    expect(ch3?.note?.text).toContain(`+${adapted.added} -${adapted.removed}`);
    expect(adapted.added + adapted.removed).toBeGreaterThan(direct.added + direct.removed);
    expect(ch4?.body[0]).toContain(`${bench.noopDirect.ns} ns에서 ${bench.noopAdapter.ns} ns`);
    expect(ch4?.body[0]).toContain(`${bench.chargeDirect.ns} ns에서 ${bench.chargeAdapter.ns} ns`);
    expect(bench.chargeAdapter.allocs).toBe(bench.chargeDirect.allocs);
    expect(bench.noopAdapter.allocs).toBe(bench.noopDirect.allocs);
    expect(ch4?.body[1]).toContain(RECORDED.cpu);
    expect(ch5?.body[2]).toContain(`파일 ${depguard.directBefore}개가 걸렸고`);
    expect(depguard.adaptedBefore + depguard.adaptedAfter).toBe(0);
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
