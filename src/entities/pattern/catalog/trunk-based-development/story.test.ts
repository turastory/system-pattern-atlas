import { describe, expect, it } from "vitest";

import {
  ABSTRACTION_STEPS,
  CLEANUP,
  COUPON_BRANCH,
  FLAG_REF_COUNT,
  FLAG_REFS,
  mergeOf,
  outcomeOf,
  PRICING_BRANCH,
  probes,
  SUMMARY,
  won,
} from "@/entities/pattern/catalog/trunk-based-development/simulation";
import { STORY } from "@/entities/pattern/catalog/trunk-based-development/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("trunk-based-development story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const c = COUPON_BRANCH;
    expect(ch1?.body[1]).toContain(`${c.ageHours}시간 만에 합쳐졌고`);
    expect(ch1?.body[1]).toContain(`커밋 ${c.behind}개만큼`);
    expect(ch1?.body[1]).toContain(
      `브랜치는 ${c.divergence.branchLines}줄, main은 ${c.divergence.trunkLines}줄`,
    );
    expect(ch1?.body[1]).toContain(`파일이 ${c.divergence.sharedFiles.length}개`);
    expect(ch1?.body[1]).toContain(
      `파일 ${Object.keys(c.conflicts).length}개에서 ${c.conflictLines}줄이 충돌`,
    );
    expect(ch1?.body[1]).toContain(`${mergeOf("feature", "cho", 5)!.conflictLines}줄이 충돌`);
    const trunk = SUMMARY.trunk;
    expect(ch2?.body[1]).toContain(
      `${SUMMARY.feature.merges}번에서 ${trunk.merges}번으로 늘었고, 가장 오래 산 브랜치는 ${trunk.maxAgeHours}시간, 충돌은 ${trunk.conflictedMerges}번`,
    );
    expect(ch2?.body[1]).toContain(
      `쿠폰(${c.ageHours}시간)과 가격(${PRICING_BRANCH.ageHours}시간)`,
    );
    const [, d2, d3, d4] = probes("trunk");
    expect(ch2?.note?.text).toContain(`${won(d2!.on.total)}이 나왔습니다`);
    expect(ch3?.body[1]).toContain(
      `2일째와 3일째 ${won(d3!.on.total)}, 상한이 들어온 4일째부터 ${won(d4!.on.total)}`,
    );
    expect(probes("trunk").every((p) => p.off.total === 50000)).toBe(true);
    const lines = ABSTRACTION_STEPS.map((s) => s.divergence.branchLines);
    expect(ch4?.body[1]).toContain(`(바뀐 줄 ${lines[0]}줄)`);
    expect(ch4?.body[1]).toContain(`(${lines[1]}줄)`);
    expect(ch4?.body[1]).toContain(`(${lines[2]}줄)`);
    expect(ch4?.body[1]).toContain(`(${lines[3]}줄)`);
    expect(ch4?.body[1]).toContain(`한 번에 ${PRICING_BRANCH.divergence.branchLines}줄로`);
    expect(ch5?.body[0]).toContain(`병합은 ${trunk.merges}번으로`);
    expect(ch5?.body[1]).toContain(`파일 ${FLAG_REFS.length}개에 ${FLAG_REF_COUNT}곳`);
    expect(ch5?.body[1]).toContain(`${CLEANUP.divergence.branchLines}줄을 바꿨습니다`);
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
