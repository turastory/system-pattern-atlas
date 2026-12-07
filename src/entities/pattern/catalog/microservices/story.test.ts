import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/microservices/recordedRuns";
import {
  MONOLITH_ORDERS_PER_SERVICE_ORDER,
  outcomeOf,
  txCounts,
} from "@/entities/pattern/catalog/microservices/simulation";
import { STORY } from "@/entities/pattern/catalog/microservices/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("microservices story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5] = STORY.ko.chapters;
    const { latency, slow, tx, deps, down } = RECORDED;
    expect(ch1?.body[1]).toContain(`p50이 ${latency.monolith.p50Us}µs`);
    expect(ch1?.body[1]).toContain(`${tx.monolith.orders - tx.monolith.placed}건은`);
    expect(ch1?.body[1]).toContain(`남은 예약이 ${tx.monolith.leaked}건`);
    expect(ch2?.body[1]).toContain(
      `모놀리스는 lab 패키지 ${deps.monolith}개를, 각 서비스는 ${deps["payment-svc"]}개`,
    );
    expect(RECORDED.deployChanged).toEqual({
      monolith: true,
      "order-svc": false,
      "inventory-svc": false,
      "payment-svc": true,
    });
    expect(ch3?.body[1]).toContain(`호출을 ${n(latency.services.networkCalls)}번`);
    expect(ch3?.body[1]).toContain(
      `한 프로세스에서 ${latency.monolith.p50Us}µs, 서비스로 나눠 loopback HTTP를 거치면 ${latency.services.p50Us}µs`,
    );
    expect(ch3?.body[1]).toContain(`${latency.monolith.p99Us}µs와 ${latency.services.p99Us}µs`);
    expect(ch3?.body[1]).toContain(`주문 ${MONOLITH_ORDERS_PER_SERVICE_ORDER}건을`);
    expect(ch4?.body[0]).toContain(`주문 ${down.orders}건이 connection refused`);
    expect(ch4?.body[1]).toContain(
      `주문 ${slow.noTimeout.orders}건에 ${n(slow.noTimeout.totalMs)}ms`,
    );
    expect(ch4?.body[1]).toContain(`각각 ${slow.timeout300.maxMs}ms 안에`);
    expect(ch4?.body[1]).toContain(`모두 ${n(slow.timeout300.totalMs)}ms`);
    expect(ch4?.body[1]).toContain(`결제는 ${slow.breaker.paymentCalls}번만`);
    expect(ch4?.body[1]).toContain(`${slow.breaker.orders}건이 ${slow.breaker.totalMs}ms`);
    expect(ch4?.body[2]).toContain(`${slow.timeout300.charged}건을 모두 결제`);
    expect(ch5?.body[1]).toContain(
      `예약 ${n(tx.noCompensation.reserved)}건에 결제 ${tx.noCompensation.charged}건으로 예약 ${tx.noCompensation.leaked}건`,
    );
    expect(ch5?.body[1]).toContain(`남은 예약이 ${tx.saga.leaked}건`);
    expect(ch5?.body[2]).toContain(
      `주문 ${RECORDED.crashed}건을 넣자 예약 ${tx.sagaCrash.leaked}건`,
    );
    expect(txCounts("sagaCrash", 1000)).toEqual(tx.sagaCrash);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      if (chapter.scene !== "costs")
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
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
