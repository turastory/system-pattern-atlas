import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/api-gateway/recordedRuns";
import {
  outcomeOf,
  refusedAtServices,
  SCENES,
  screenMs,
  simulate,
  stoppedAtGateway,
} from "@/entities/pattern/catalog/api-gateway/simulation";
import { STORY } from "@/entities/pattern/catalog/api-gateway/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("api-gateway story", () => {
  it("quotes the model runs", () => {
    const [ch1, , ch3, ch4, ch5] = STORY.ko.chapters;
    const direct = simulate(SCENES.direct);
    expect(ch1?.body[1]).toContain(
      `요청 ${direct.hops.length}건 중 토큰이 없거나 틀린 ${refusedAtServices(direct)}건`,
    );
    const offload = simulate(SCENES.offload);
    expect(ch3?.body[0]).toContain(`틀린 요청 ${stoppedAtGateway(offload, 401)}건`);
    expect(refusedAtServices(offload)).toBe(0);
    const limit = simulate(SCENES.limit);
    expect(ch4?.body[0]).toContain(`max_tokens를 ${SCENES.limit.perUser.maxTokens}로`);
    expect(ch4?.body[0]).toContain(`8건 중 ${stoppedAtGateway(limit, 429)}건이 429`);
    const [chatty, aggregated] = screenMs(simulate(SCENES.aggregate));
    expect(ch5?.body[1]).toContain(`왕복이 ${SCENES.aggregate.rttMs}ms`);
    expect(ch5?.body[1]).toContain(`${chatty}ms, /home 한 번은 ${aggregated}ms`);
  });

  it("quotes the recorded runs", () => {
    const [, , ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const { auth, limit, aggregate, hop, memoryMiB, down } = RECORDED;
    expect(ch3?.body[1]).toContain(
      `토큰 없는 호출 ${auth.noToken.calls}건과 다른 키로 서명한 호출 ${auth.wrongKey.calls}건이 모두 401`,
    );
    expect(ch3?.body[1]).toContain(`orders는 ${auth.noToken.ordersReceived}건`);
    expect(ch3?.body[1]).toContain(`orders는 ${auth.spoofedHeaderSeen}를 받았습니다`);
    expect(ch3?.body[1]).toContain(`orders는 ${auth.bypassSeen}을 믿었습니다`);
    expect(ch4?.body[1]).toContain(
      `${limit.user42.calls}건 중 ${limit.user42.s200}건이 200, ${limit.user42.s429}건이 429`,
    );
    expect(ch4?.body[1]).toContain(`orders는 ${limit.user42.ordersReceived}건만`);
    expect(ch4?.body[1]).toContain(`user-7의 ${limit.user7.s200}건은 모두 200`);
    expect(ch5?.body[1]).toContain(`${aggregate.delayMs}ms를 더하자`);
    expect(ch5?.body[1]).toContain(
      `차례로 두 번 ${aggregate.sequential.p50Ms}ms, /home 한 번 ${aggregate.aggregated.p50Ms}ms`,
    );
    expect(ch5?.body[1]).toContain(`${aggregate.parallel.p50Ms}ms`);
    expect(ch6?.body[0]).toContain(`호출 ${down.ordersErrors}건씩이 모두 연결에 실패`);
    expect(ch6?.body[0]).toContain(`직접 보낸 ${down.directOk}건은 모두 200`);
    expect(ch6?.body[1]).toContain(
      `직접 ${hop.direct.p50Ms}ms, 게이트웨이를 거치면 ${hop.gateway.p50Ms}ms`,
    );
    expect(ch6?.body[1]).toContain(`${hop.directAgain.p50Ms}ms와 ${hop.gatewayAgain.p50Ms}ms`);
    expect(ch6?.body[1]).toContain(`${memoryMiB.gateway}MiB`);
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
