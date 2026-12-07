import { describe, expect, it } from "vitest";

import { placesOf, RECORDED } from "@/entities/pattern/catalog/state/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/state/simulation";
import { STORY } from "@/entities/pattern/catalog/state/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("state story", () => {
  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4] = STORY.ko.chapters;
    const { property, decls, lint, tscConstonly } = RECORDED;
    expect(ch2?.body[0]).toContain(`이벤트 순서 ${n(property.flagsBefore.sequences)}개`);
    expect(ch2?.body[1]).toContain(`${property.flagsBefore.violations}개 순서가 규칙을 어겼`);
    expect(property.flagsBefore.first).toBe("pay,cancel,ship:ship_after_cancel");
    expect(ch2?.body[1]).toContain("가장 짧은 예는 결제, 취소, 배송");
    expect(ch3?.body[1]).toContain(`${n(property.tableBefore.sequences)}개 순서가 모두`);
    expect(property.tableBefore.violations).toBe(0);
    expect(ch4?.body[0]).toContain(
      `pack을 포함해 ${decls.flags.changed.length + decls.flags.added.length}곳, 전이 표 버전은 ${decls.table.changed.length}곳`,
    );
    expect(ch4?.body[1]).toContain(`전이 표 버전에서는 ${lint.table.length}곳`);
    expect(ch4?.body[1]).toContain(`Event.String과 Fire ${lint.flags.length}곳만`);
    expect(placesOf("table").every((place) => place.flagged)).toBe(true);
    expect(ch4?.body[1]).toContain(tscConstonly.code);
    expect(ch4?.body[2]).toContain(
      `${n(property.flagsAfter.sequences)}개 순서 중 ${n(property.flagsAfter.violations)}개`,
    );
    expect(property.flagsAfter.first).toBe("pay,cancel,pack:pack_after_cancel");
    expect(ch4?.body[2]).toContain(`전이 표 버전은 ${property.tableAfter.violations}개`);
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
