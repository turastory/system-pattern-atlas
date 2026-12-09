import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/flp-impossibility/recordedRuns";
import { outcomeOf, timelyFrames } from "@/entities/pattern/catalog/flp-impossibility/simulation";
import { STORY } from "@/entities/pattern/catalog/flp-impossibility/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("flp-impossibility story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const k = RECORDED.keepBivalent;
    const r4 = RECORDED.explore.at(-1);
    const bivalent = RECORDED.initialValence.filter(([, v]) => v === 3).length;
    expect(ch1?.body[1]).toContain(`${timelyFrames().events.length}단계 만에`);
    expect(ch2?.body[1]).toContain(`${bivalent}가지가 이가`);
    expect(ch3?.body[1]).toContain(`${k.steps}단계, ${k.rounds}라운드`);
    expect(ch3?.body[1]).toContain(`최대 ${k.maxWait}단계`);
    expect(ch3?.body[2]).toContain(`구성 ${n(r4?.states ?? 0)}개`);
    expect(ch3?.body[2]).toContain(`${r4?.longestUndecided}단계`);
    expect(ch4?.body[0]).toContain("0개");
    const c = RECORDED.coin;
    expect(ch5?.body[0]).toContain(`시드 ${n(c.seeds)}개가 모두 결정`);
    expect(ch5?.body[0]).toContain(`평균 ${c.mean}, 최대 ${c.max}`);
    expect(ch5?.body[1]).toContain(`${RECORDED.keepSplit.rounds}라운드까지`);
    const g = RECORDED.afterGst;
    expect(ch6?.body[1]).toContain(`${g.coordinator.longestUndecided + 1}단계 안에`);
    expect(ch6?.body[1]).toContain(`실행이 ${g.keepCrash.undecidedEnds}개`);
    expect(ch6?.body[1]).toContain(`${g.coordinatorCrash.longestUndecided + 1}단계 안에`);
    expect(ch6?.body[2]).toContain(`etcd ${RECORDED.etcd}`);
  });

  it("says the same numbers in English", () => {
    const [, , ch3, , ch5, ch6] = STORY.en.chapters;
    const k = RECORDED.keepBivalent;
    expect(ch3?.body[1]).toContain(`${k.steps} steps and ${k.rounds} rounds`);
    expect(ch3?.body[2]).toContain(`${n(RECORDED.explore.at(-1)?.states ?? 0)} configurations`);
    expect(ch5?.body[0]).toContain(`${RECORDED.coin.mean} on average and ${RECORDED.coin.max}`);
    expect(ch6?.body[1]).toContain(`left ${RECORDED.afterGst.keepCrash.undecidedEnds} runs`);
    expect(ch6?.body[2]).toContain(`etcd ${RECORDED.etcd}`);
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
