import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/decorator/recordedRuns";
import { nsPerLayer, outcomeOf } from "@/entities/pattern/catalog/decorator/simulation";
import { STORY } from "@/entities/pattern/catalog/decorator/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("decorator story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { combo, chain, order, bench, forbidigo } = RECORDED;
    expect(ch1?.body[1]).toContain(`타입 ${combo.n3.types}개`);
    expect(ch1?.body[1]).toContain(`${combo.n3.sitesPerFeature}곳`);
    expect(ch2?.body[0]).toContain(`${combo.n3.types}개에서 ${combo.n4.types}개`);
    expect(ch2?.body[0]).toContain(`${combo.n3.lines}줄에서 ${combo.n4.lines}줄`);
    expect(ch2?.body[0]).toContain(`${combo.n4.sitesPerFeature}곳`);
    expect(ch2?.body[2]).toContain(`${combo.n4.types}개 타입`);
    expect(ch3?.body[2]).toContain(`타입은 ${chain.types}개`);
    expect(ch3?.body[2]).toContain(`${chain.lines}줄`);
    expect(ch4?.body[0]).toContain(`${order.calls}번의 로그 ${order.calls}줄`);
    expect(ch4?.body[0]).toContain(`${order.logAuth.loggingOutside}줄이었고`);
    expect(ch4?.body[0]).toContain(`${order.logAuth.loggingInside}줄 모두`);
    expect(ch4?.body[1]).toContain(`호출 ${order.metricsRetry.outside.counted}건`);
    expect(ch4?.body[1]).toContain(`시도 ${order.metricsRetry.inside.counted}건`);
    const { timeoutOutside, retryOutside } = order.retryTimeout;
    expect(ch5?.body[0]).toContain(`중앙값 ${timeoutOutside.medianMs.toFixed(1)} ms`);
    expect(ch5?.body[0]).toContain(`중앙값 ${retryOutside.medianMs.toFixed(1)} ms`);
    expect(ch6?.body[0]).toContain(`0층은 ${bench.layers[0]?.ns} ns`);
    expect(ch6?.body[0]).toContain(`8층은 ${bench.layers[4]?.ns} ns`);
    expect(ch6?.body[0]).toContain(`약 ${nsPerLayer()} ns`);
    expect(ch6?.body[1]).toContain(
      `${bench.each.logging.ns} ns에 할당 ${bench.each.logging.allocs}번`,
    );
    expect(ch6?.body[1]).toContain(`${bench.each.auth.ns} ns에 할당 ${bench.each.auth.allocs}번`);
    expect(ch6?.body[1]).toContain(`${bench.stack.ns} ns에 할당 ${bench.stack.allocs}번`);
    expect(ch6?.body[1]).toContain(RECORDED.cpu);
    expect(ch6?.body[3]).toContain(`호출 ${forbidigo.bypass}곳`);
    expect(ch6?.body[3]).toContain(`${forbidigo.bypassWithoutTypes}곳이었습니다`);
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
