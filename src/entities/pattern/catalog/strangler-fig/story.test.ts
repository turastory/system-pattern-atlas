import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/strangler-fig/recordedRuns";
import {
  driftAt,
  onNew,
  outcomeOf,
  SCENES,
  simulate,
  wrongAnswers,
} from "@/entities/pattern/catalog/strangler-fig/simulation";
import { STORY } from "@/entities/pattern/catalog/strangler-fig/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("strangler-fig story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const bigbang = simulate(SCENES.bigbang);
    expect(ch1?.body[1]).toContain(`요청 ${bigbang.served.length}건이`);
    expect(ch1?.body[1]).toContain(`3건 중 ${wrongAnswers(bigbang)}건`);
    expect(ch1?.body[1]).toContain(`새 주문 ${driftAt(bigbang)}건`);
    const facade = simulate(SCENES.facade);
    expect(onNew(facade, 10)).toBe(0);
    expect(ch2?.body[1]).toContain(`10건 중 ${onNew(facade)}건을 새 시스템`);
    const shadow = simulate(SCENES.shadow);
    expect(ch3?.body[1]).toContain(
      `주문 ${shadow.served.length}건을 비교하자 ${wrongAnswers(shadow)}건`,
    );
    expect(ch4?.body[1]).toContain(`새 주문 ${driftAt(simulate(SCENES.writes))}건`);
    expect(ch5?.body[0]).toContain(`누락은 ${driftAt(simulate(SCENES.rollback))}건에서`);
    expect(ch6?.body[1]).toContain(`요청 ${onNew(simulate(SCENES.done))}건은 모두 새 시스템`);
  });

  it("quotes the recorded runs", () => {
    const [, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { steps, compare, drift, rollback } = RECORDED;
    expect(ch2?.body[1]).toContain(steps.map((row) => `${row.sharePct}%`).join(", "));
    expect(ch3?.body[1]).toContain(
      `주문 ${compare.compared}건 중 ${compare.differFloor}건이 달랐습니다(옛 시스템 ${compare.example.legacy}, 새 시스템 ${compare.example.modern})`,
    );
    expect(ch3?.body[1]).toContain(`${compare.differHalfUp}건이었습니다`);
    expect(ch4?.body[1]).toContain(
      `주문은 ${n(1000)}건인데 order_count의 합은 ${1000 - drift.step3}`,
    );
    expect(ch5?.body[1]).toContain(`요청 ${n(rollback.requests)}건`);
    expect(ch5?.body[1]).toContain(`실패한 요청은 ${rollback.errors}건`);
    expect(ch5?.body[1]).toContain(
      `${rollback.postsModern}건이 새 시스템으로, 뒤 ${rollback.postsLegacy}건이 옛 시스템`,
    );
    expect(ch5?.body[1]).toContain(`누락은 ${drift.afterRollback}건에서 멈췄습니다`);
    expect(ch6?.body[1]).toContain(`누락 ${drift.end}건은 그대로`);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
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
