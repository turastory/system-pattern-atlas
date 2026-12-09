import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/byzantine-generals/recordedRuns";
import { outcomeOf } from "@/entities/pattern/catalog/byzantine-generals/simulation";
import { STORY } from "@/entities/pattern/catalog/byzantine-generals/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("byzantine-generals story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const [three, four, five] = RECORDED.om1;
    expect(ch1?.body[2]).toContain(
      `전략 ${three?.strategies}개 가운데 ${three?.ic2Broken}개가 IC2`,
    );
    const { byzantine, crash } = RECORDED.oneRound;
    expect(ch2?.body[0]).toContain(`${n(byzantine.pairs)}개`);
    expect(ch2?.body[1]).toContain(
      `전략 ${byzantine.strategies}개를 모두 견딘 쌍은 이 시뮬레이션에서 ${byzantine.passing}개`,
    );
    expect(ch2?.body[1]).toContain(
      `전략 ${crash.strategies}개를 모두 견딘 쌍이 ${crash.passing}개`,
    );
    expect(ch3?.body[1]).toContain(`배신 전략 ${four?.strategies}개`);
    expect(ch3?.body[1]).toContain(`${five?.strategies}개를 모두`);
    expect(ch3?.body[1]).toContain(`${n(RECORDED.om2Sampled[0].strategies)}개씩`);
    for (const row of RECORDED.messages) {
      expect(ch4?.body[0]).toContain(`OM(${row.m})`);
      expect(ch4?.body[0]).toContain(n(row.measured));
      expect(ch4?.body[0]).toContain(n(row.lastRound));
    }
    expect(ch5?.body[1]).toContain(`전략 ${RECORDED.sm1[0].strategies}개`);
    expect(ch5?.body[1]).toContain(`${RECORDED.sm1[1].strategies}개를 모두`);
    expect(ch6?.body[1]).toContain(`CometBFT ${RECORDED.cometbft}`);
    expect(ch6?.body[1]).toContain(
      `(${RECORDED.comet.prevotes[1].power}/${RECORDED.comet.totalPower})`,
    );
    expect(ch6?.body[1]).toContain(
      `(${RECORDED.comet.prevotes[2].power}/${RECORDED.comet.totalPower})`,
    );
  });

  it("says the same numbers in English", () => {
    const [ch1, ch2, ch3, ch4, , ch6] = STORY.en.chapters;
    expect(ch1?.body[2]).toContain(
      `${RECORDED.om1[0].ic2Broken} of ${RECORDED.om1[0].strategies} strategies`,
    );
    expect(ch2?.body[1]).toContain(`${RECORDED.oneRound.crash.passing} pairs survived`);
    expect(ch3?.body[1]).toContain(`all ${RECORDED.om1[1].strategies} traitor strategies`);
    expect(ch4?.body[0]).toContain(`OM(3) ${n(RECORDED.messages[2].measured)}`);
    expect(ch6?.body[1]).toContain(`CometBFT ${RECORDED.cometbft}`);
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
