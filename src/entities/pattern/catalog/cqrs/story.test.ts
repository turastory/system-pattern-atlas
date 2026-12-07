import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/cqrs/recordedRuns";
import {
  lastFrame,
  outcomeOf,
  queries,
  simulate,
} from "@/entities/pattern/catalog/cqrs/simulation";
import { STORY } from "@/entities/pattern/catalog/cqrs/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("cqrs story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const join = lastFrame(simulate("join"));
    expect(ch1?.body[1]).toContain(
      `3행을 돌려주려고 테이블 ${join.joined.length}개에서 ${join.rowsTouched}행`,
    );
    expect(queries(simulate("inline"))).toEqual([true]);
    expect(ch2?.body[1]).toContain("쓰자마자 조회에 보입니다");
    expect(queries(simulate("async"))).toEqual([false, true]);
    expect(ch3?.body[1]).toContain("쓴 직후의 조회는 새 주문을 놓치고");
    const waited = simulate("wait").frames.find((frame) => frame.caption.kind === "wait");
    expect(ch4?.body[1]).toContain(
      `체크포인트 ${waited?.checkpoint}이 위치 ${waited?.log}에 닿기를`,
    );
    const rebuilt = lastFrame(simulate("rebuild"));
    expect(ch5?.body[1]).toContain(
      `이벤트 ${rebuilt.log}개를 3개씩 재생해 같은 ${rebuilt.readRows}행`,
    );
  });

  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const q = RECORDED.queries;
    expect(ch1?.body[1]).toContain(
      `주문 ${n(RECORDED.seed.orders)}건, 주문 줄 ${n(RECORDED.seed.orderLines)}건`,
    );
    expect(ch1?.body[1]).toContain(
      `${q["my-orders-join"].ms}ms(버퍼 ${q["my-orders-join"].buffers}개)`,
    );
    expect(ch1?.body[1]).toContain(
      `${q["top-products-join"].ms.toFixed(2)}ms, 버퍼 ${n(q["top-products-join"].buffers)}개`,
    );
    expect(ch2?.body[1]).toContain(
      `${q["my-orders-read"].ms}ms(버퍼 ${q["my-orders-read"].buffers}개)`,
    );
    expect(ch2?.body[1]).toContain(
      `${q["top-products-read"].ms.toFixed(2)}ms(버퍼 ${q["top-products-read"].buffers}개)`,
    );
    expect(ch2?.note?.text).toContain(
      `${RECORDED.write.asyncP50Ms}ms에서 ${RECORDED.write.inlineP50Ms}ms로`,
    );
    const lag = RECORDED.lag;
    expect(ch3?.body[1]).toContain(`주문 ${lag.orders}건을 쓰고 바로 읽자 ${lag.misses}번 모두`);
    expect(ch3?.body[1]).toContain(
      `p50 ${lag.visibleP50Ms}ms, 최대 ${lag.visibleMaxMs.toFixed(2)}ms`,
    );
    const wait = RECORDED.waitForPosition;
    expect(ch4?.body[1]).toContain(`놓친 조회가 ${wait.misses}번`);
    expect(ch4?.body[1]).toContain(`p50 ${wait.waitP50Ms}ms, 최대 ${wait.waitMaxMs}ms`);
    const r = RECORDED.rebuild;
    expect(ch5?.body[1]).toContain(`이벤트 ${n(r.events)}개를 5,000개씩 ${r.calls}번 재생해`);
    expect(ch5?.body[1]).toContain(`${r.seconds}초`);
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
