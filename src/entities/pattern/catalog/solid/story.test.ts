import { describe, expect, it } from "vitest";

import { COPY } from "@/entities/pattern/catalog/solid/copy";
import { RECORDED } from "@/entities/pattern/catalog/solid/recordedRuns";
import { framesOf, outcomeOf } from "@/entities/pattern/catalog/solid/simulation";
import { STORY } from "@/entities/pattern/catalog/solid/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("solid story", () => {
  it("quotes the recorded runs", () => {
    const [srp, ocp, lsp, isp, dip] = STORY.ko.chapters;
    const r = RECORDED;
    expect(srp?.body[1]).toContain(`테스트 ${r.srp.format.mixedRerun}개를 모두 다시`);
    expect(srp?.body[1]).toContain(`pay 테스트 ${r.srp.tests - r.srp.format.splitRerun}개는 캐시`);
    expect(srp?.body[1]).toContain(`나눈 쪽도 ${r.srp.tax.splitRerun}개를 다시`);
    expect(ocp?.body[1]).toContain(`switch ${r.ocp.switchCasesAdded}곳`);
    expect(lsp?.body[1]).toContain(`MapStore는 ${r.lsp.mapPassed}개를 통과`);
    expect(lsp?.body[1]).toContain(`넣은 키 ${r.lsp.users}개`);
    expect(lsp?.body[1]).toContain(`BoundedStore에서는 ${r.lsp.boundedLoggedIn}명`);
    expect(isp?.body[1]).toContain(`${r.isp.fat.total}개 메서드`);
    expect(isp?.body[1]).toContain(`${r.isp.fat.unusedStubs}개는 부르지 않는`);
    expect(isp?.body[1]).toContain(`가짜의 메서드는 ${r.isp.split.total}개`);
    expect(isp?.body[1]).toContain(`가짜 ${r.isp.compactFatBrokenFakes}개가 missing method`);
    expect(isp?.body[1]).toContain(`메서드 ${r.lint.interfacebloat}개로`);
    expect(dip?.body[1]).toContain(`${r.dip.directDeps}개로 셌고`);
    expect(dip?.body[1]).toContain(`의존 패키지는 ${r.dip.invertedDeps}개`);
    expect(dip?.body[1]).toContain(r.dip.directSendWithoutSmtp);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
  });

  it("has a caption for every frame in both languages", () => {
    for (const chapter of STORY.ko.chapters)
      for (const locale of ["ko", "en"] as const)
        expect(COPY[locale].captions[chapter.scene], chapter.scene).toHaveLength(
          framesOf(chapter.scene).length,
        );
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
