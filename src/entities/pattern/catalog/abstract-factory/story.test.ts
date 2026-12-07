import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/abstract-factory/recordedRuns";
import { outcomeOf, summaryOf } from "@/entities/pattern/catalog/abstract-factory/simulation";
import { STORY } from "@/entities/pattern/catalog/abstract-factory/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("abstract-factory story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { choices, mixrun, schema, uploads } = RECORDED;
    const mixed = mixrun.perproduct.find((run) => run.failed > 0);
    expect(ch1?.body[1]).toContain(
      `조합은 ${choices.perproductBefore.combos}개였고 그중 ${choices.perproductBefore.mixed}개`,
    );
    expect(ch2?.body[0]).toContain(`업로드 ${uploads}개`);
    expect(ch2?.body[1]).toContain(`blob ${mixed?.blob}, queue ${mixed?.queue} 설정에서`);
    expect(ch2?.body[1]).toContain(`${uploads}개 중 ${mixed?.failed}개가 실패`);
    expect(mixrun.factory.every((run) => run.ok === uploads)).toBe(true);
    expect(ch3?.body[2]).toContain(
      `조합은 ${choices.factoryBefore.combos}개, 섞인 조합은 ${choices.factoryBefore.mixed}개`,
    );
    expect(ch4?.body[0]).toContain(`새 파일 ${summaryOf("factory", "family").created}개`);
    expect(ch4?.body[1]).toContain(
      `${choices.perproductFamily.combos}개로 늘었고 그중 ${choices.perproductFamily.mixed}개`,
    );
    expect(ch4?.body[1]).toContain(`추상 팩토리 쪽은 ${choices.factoryFamily.combos}개`);
    expect(ch5?.body[0]).toContain(
      `구체 팩토리 ${summaryOf("factory", "kind").factories}개가 모두`,
    );
    expect(ch5?.body[0]).toContain(`조합은 ${choices.perproductKind.combos}개`);
    expect(ch6?.body[0]).toContain(`제품군 설정 ${schema.factory.valid}개를 통과`);
    expect(ch6?.body[0]).toContain(`제품마다 설정 ${schema.perproduct.invalid}개를 모두 거부`);
  });

  it("says the same numbers in English", () => {
    const [ch1, ch2, , ch4, ch5, ch6] = STORY.en.chapters;
    const { choices, schema } = RECORDED;
    expect(ch1?.body[1]).toContain(`allow ${choices.perproductBefore.combos} combinations`);
    expect(ch2?.body[1]).toContain("10 of 20 jobs failed");
    expect(ch4?.body[1]).toContain(`grew to ${choices.perproductFamily.combos}`);
    expect(ch5?.body[0]).toContain(`reached ${choices.perproductKind.combos}`);
    expect(ch6?.body[0]).toContain(`passed the ${schema.factory.valid} family configs`);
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
