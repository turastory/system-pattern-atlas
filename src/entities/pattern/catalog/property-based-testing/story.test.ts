import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/property-based-testing/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/property-based-testing/simulation";
import { STORY } from "@/entities/pattern/catalog/property-based-testing/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("property-based-testing story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { roundtrip, split, quick, replay } = RECORDED;
    expect(ch1?.body[1]).toContain(`예시 테스트 ${RECORDED.examples.tests}개는 모두 통과`);
    expect(ch2?.body[1]).toContain(`fast-check ${RECORDED.fastCheck}`);
    expect(ch2?.body[1]).toContain(`${roundtrip.medium.failedSeeds}개 시드에서 찾았고`);
    expect(ch2?.body[1]).toContain(`중앙값은 ${roundtrip.medium.runsToFailMedian}`);
    expect(ch3?.body[1]).toContain(
      `중앙값 ${roundtrip.runs.runsToFailMedian}, 최대 ${roundtrip.runs.runsToFailMax}`,
    );
    expect(ch3?.body[1]).toContain(`100개 시드 중 ${quick.plain.failedSeeds}개`);
    expect(ch3?.note?.text).toContain(`중앙값 ${roundtrip.runs.rawLenMedian}자`);
    expect(ch4?.body[0]).toContain(
      `${roundtrip.runs.firstRaw.length}자였고, ${roundtrip.runs.firstShrinks}번 축소`,
    );
    expect(ch4?.body[0]).toContain(`99개가 ${roundtrip.runs.firstShrunk}`);
    expect(ch4?.body[1]).toContain(`중앙값 ${quick.runs.lenMedian}자`);
    expect(ch4?.body[2]).toContain(`${split.shrunkToOneInTwo}개 시드가`);
    expect(ch4?.body[2]).toContain(
      `${split.firstShrinks}번 축소한 뒤 [${split.firstShrunk.join(", ")}]`,
    );
    expect(ch5?.body[0]).toContain(`시드가 ${RECORDED.unpinned.distinctSeeds}개 모두 달랐습니다`);
    expect(ch5?.body[1]).toContain(`seed=${replay.seed}, path=${replay.path}`);
    expect(ch5?.body[2]).toContain(`왕복 ${RECORDED.timeMs.roundtrip}ms`);
    expect(ch5?.body[2]).toContain(`${RECORDED.timeMs.examples}ms`);
  });

  it("says the same numbers in English", () => {
    const [, ch2, ch3, ch4, ch5] = STORY.en.chapters;
    const { roundtrip, replay } = RECORDED;
    expect(ch2?.body[1]).toContain(`${roundtrip.medium.failedSeeds} seeds found it`);
    expect(ch3?.body[1]).toContain(`on ${RECORDED.quick.plain.failedSeeds} of 100 seeds`);
    expect(ch4?.body[0]).toContain(`after ${roundtrip.runs.firstShrinks} shrinks`);
    expect(ch4?.body[2]).toContain(`${RECORDED.split.shrunkToOneInTwo} seeds shrank it`);
    expect(ch5?.body[1]).toContain(`seed=${replay.seed} and path=${replay.path}`);
    expect(ch5?.body[2]).toContain(`${RECORDED.timeMs.roundtrip} ms`);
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
